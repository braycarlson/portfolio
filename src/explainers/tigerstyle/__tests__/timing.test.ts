import { describe, expect, test } from 'bun:test';
import { mix } from '@/explainers/engine/easing';
import { create_random } from '@/explainers/engine/random';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { effect, music, read_due, read_level, read_wear, type Moment } from '../sound/cue';
import { Delays } from '../sound/delay';
import { PulseReader, type Pulse } from '../sound/pulse';
import { StillClock } from '../sound/still';
import { FRAME, list_frames } from './chance';
import { FakeContext } from './club';

const HOUR = 3600;
const LATE_MOST = 0.12;
const PLACES = Object.freeze([
    ['opening', 0, 7],
    ['opening', 1, 3],
    ['zero-copy', 0, 4],
    ['zero-copy', 1, 6],
    ['zero-copy', 2, 2],
    ['opening', 0, 5],
] as const);

function create_moment(parts: Partial<Moment>): Moment {
    assert(parts !== null, 'a moment is plain or it has its own times');

    return {
        clock: 0,
        id: 'opening',
        leaving: false,
        since: 0,
        started: 0,
        step: 0,
        still: false,
        world: 0,
        ...parts,
    };
}

describe('a cue comes round', () => {
    const random = create_random(29);
    const cases = Array.from({ length: 400 }, () => ({
        ahead: random() * 0.2,
        every: 0.1 + random() * 20,
        from: mix(-10, 10, random()),
        time: random() * HOUR,
    }));

    test('at its start and then after every round, however long the page is open', () => {
        for (const { ahead, every, from, time } of cases) {
            const due = read_due(music('tune', { every, from }), time, ahead);

            if (due === null) {
                expect(time + ahead).toBeLessThan(from);
                continue;
            }

            expect(from + due.round * every + due.late).toBeCloseTo(time, 6);
            expect(Number.isInteger(due.round)).toBe(true);
            expect(due.late).toBeGreaterThanOrEqual(-ahead - 1e-9);
            expect(due.late).toBeLessThan(every - ahead + 1e-9);
        }
    });

    test('only once when it has no rounds', () => {
        for (const { ahead, from, time } of cases) {
            const due = read_due(effect('knock', { from }), time, ahead);

            expect(due?.round ?? 0).toBe(0);
            expect(due === null).toBe(time + ahead < from);
        }
    });
});

describe('a cue is as loud as it says', () => {
    test.each([
        ['rise', 0, 0, 0.8],
        ['rise', 0.45, 0.36, 0.8],
        ['fall', 0, 0.8, 0],
        ['fall', 0.25, 0.8, 0.2],
    ] as const)('when it has a %s from or to %d', (name, least, before, after) => {
        const cue = music('tune', {
            level: 0.8,
            [name]: { clock: 'started', from: 2, least, to: 5 },
        });
        const levels = list_frames(7).map((started) => read_level(cue, create_moment({ started })));
        const steps = levels.slice(1).map((level, index) => level - at(levels, index));
        const way = name === 'rise' ? 1 : -1;

        expect(at(levels, 0)).toBeCloseTo(before, 9);
        expect(at(levels, levels.length - 1)).toBeCloseTo(after, 9);
        expect(Math.min(...steps.map((step) => step * way))).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.01);
    });

    test('at any moment when it neither rises nor falls', () => {
        for (const clock of [0, 1, HOUR]) {
            expect(read_level(effect('knock', { level: 0.3 }), create_moment({ clock }))).toBe(0.3);
        }
    });

    test('and grows softer when it is repeated, but never silent', () => {
        const levels = Array.from({ length: 40 }, (_, count) => read_wear(count));

        expect(levels.slice(0, 3)).toEqual([1, 1, 1]);
        expect(levels.every((level, index) => level <= (levels[index - 1] ?? 1))).toBe(true);
        expect(at(levels, 5)).toBeLessThan(0.6);
        expect(Math.min(...levels)).toBe(0.4);
    });
});

describe('the sound of a new page', () => {
    test('starts late enough to be heard whole, and catches up without a jump', () => {
        const delays = new Delays();
        delays.begin(create_moment({}), { heard: 9.95, now: 10 });

        const lates = list_frames(40).map((time) => delays.read('clock', 10 + time).late);
        const steps = lates.slice(1).map((late, index) => at(lates, index) - late);

        expect(at(lates, 0)).toBeCloseTo(0.09, 6);
        expect(lates.at(-1)).toBe(0);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps)).toBeLessThan(FRAME * 0.005);
    });

    test('says how fast it catches up, as long as it is behind', () => {
        const delays = new Delays();
        delays.begin(create_moment({}), { heard: 9.95, now: 10 });

        for (const time of list_frames(40, 0.25)) {
            const before = delays.read('started', 10 + time);
            const after = delays.read('started', 10.2 + time);

            if (after.pace > 0) {
                expect((before.late - after.late) / 0.2).toBeCloseTo(before.pace, 6);
            }

            expect(before.pace > 0).toBe(before.late > 0);
        }
    });

    test('is never far behind, however slow the headphones are', () => {
        const delays = new Delays();
        delays.begin(create_moment({}), { heard: 9.4, now: 10 });

        expect(delays.read('clock', 10).late).toBe(LATE_MOST);
    });

    test('goes on without a delay when only the step changes', () => {
        const delays = new Delays();
        delays.begin(create_moment({}), { heard: 9.95, now: 10 });
        delays.begin(create_moment({ since: 0, started: 60, step: 1 }), { heard: 69.95, now: 70 });

        expect(delays.read('started', 70).late).toBe(0);
        expect(delays.read('world', 70).late).toBe(0);
        expect(delays.read('clock', 70).late).toBeCloseTo(0.09, 6);
        expect(delays.read('since', 70).late).toBeCloseTo(0.09, 6);
    });

    test('is on time when it is switched on in the middle of a step', () => {
        const delays = new Delays();
        delays.begin(create_moment({ since: 12, started: 40 }), { heard: 9.95, now: 10 });

        expect(delays.read('clock', 10)).toEqual({ late: 0, pace: 0 });
        expect(delays.read('started', 10)).toEqual({ late: 0, pace: 0 });
    });
});

describe('the time of the sound', () => {
    const BLOCK = 0.01;
    const LATENCY = 0.05;

    function read(reader: PulseReader, stamp: number, parts: Partial<FakeContext>): Pulse {
        assert(reader !== null, 'nobody looks at the clock');
        assert(stamp >= 0, 'the page has a time');
        assert(parts !== null, 'the sound card has settings');

        const context = Object.assign(new FakeContext(), parts);
        const pulse = reader.read(context as unknown as AudioContext, stamp);
        assert(pulse !== null, 'the sound card stands still');

        return pulse;
    }

    function read_blocks(time: number, stamp: number, reader: PulseReader): number {
        assert(time >= 0, 'the sound has a time');
        assert(stamp >= 0, 'the page has a time');
        assert(reader !== null, 'nobody looks at the clock');

        const { heard, now } = read(reader, stamp, { 'outputLatency': LATENCY, time });

        expect(now - heard).toBeCloseTo(LATENCY, 9);
        expect(now).toBeGreaterThan(time - BLOCK);

        return now;
    }

    test('runs evenly although the sound card counts in blocks', () => {
        const reader = new PulseReader();
        const random = create_random(5);
        const [blocks, shakes]: [number[], number[]] = [[], []];
        let time = 3;
        let before = 0;

        for (let index = 0; index < 1200; index += 1) {
            const spent = FRAME * mix(0.8, 1.2, random());
            const [early, late] = [time, time + spent].map((now) => Math.floor(now / BLOCK));
            time += spent;

            const now = read_blocks(time, 7000 + time * 1000, reader);

            if (index > 200) {
                blocks.push(Math.abs(((late ?? 0) - (early ?? 0)) * BLOCK - spent));
                shakes.push(Math.abs(now - before - spent));

                expect(Math.abs(now - time)).toBeLessThan(BLOCK * 1.1);
            }

            before = now;
        }

        const [raw, shaken] = [blocks, shakes].map((list) => (
            list.reduce((sum, shake) => sum + shake, 0) / list.length
        ));

        expect(Math.max(...shakes)).toBeLessThan(BLOCK * 0.6);
        expect(shaken ?? 1).toBeLessThan((raw ?? 0) * 0.6);
    });

    test('waits while the sound card stands still, and not while it counts slowly', () => {
        const reader = new PulseReader();
        const context = new FakeContext();
        const states = list_frames(6).map((page) => {
            const card = page < 2 ? page : 2 + Math.max(0, page - 4);
            context.time = Math.floor(card / 0.2 + 1e-6) * 0.2;

            const pulse = reader.read(context as unknown as AudioContext, page * 1000);

            return { page, waits: pulse === null };
        });
        const waiting = states.filter(({ waits }) => waits).map(({ page }) => page);

        expect(Math.min(...waiting)).toBeCloseTo(2.25, 1);
        expect(Math.max(...waiting)).toBeCloseTo(4.2, 1);
        expect(waiting.length).toBe(states.filter(({ page }) => (
            page >= at(waiting, 0) && page <= at(waiting, waiting.length - 1)
        )).length);
    });

    test('follows at once when the sound card stood still for a while', () => {
        const reader = new PulseReader();

        for (const time of list_frames(3)) read_blocks(time, 1000 + time * 1000, reader);

        const now = read_blocks(3.02, 1000 + 63_020, reader);

        expect(Math.abs(now - 3.02)).toBeLessThan(BLOCK * 1.1);
    });

    test.each([
        [undefined, undefined, 2],
        [0.02, 0, 1.98],
        [0.02, 0.3, 1.7],
        [undefined, 4, 1.4],
    ])('is known with a latency of %p and %p', (base_latency, output_latency, wanted) => {
        const parts = {
            'baseLatency': base_latency,
            'outputLatency': output_latency,
            time: 2,
        } as Partial<FakeContext>;

        const { heard, now } = read(new PulseReader(), 0, parts);

        expect(now).toBeCloseTo(2, 9);
        expect(heard).toBeCloseTo(wanted, 9);
    });
});

test('a page without movement keeps its own time', () => {
    const clock = new StillClock();
    let [page, started, world] = ['', 0, 0];

    for (const [id, step, seconds] of PLACES) {
        const frames = list_frames(seconds).length;
        const stays = id === page;

        for (let index = 0; index < frames; index += 1) {
            const { clock: time, since, started: spent, still, ...others } = (
                clock.read(id, step, FRAME)
            );
            started = index === 0 && !stays ? 0 : started + FRAME;
            world += FRAME;

            expect(since).toBeCloseTo(index * FRAME, 6);
            expect(time).toBe(since);
            expect(spent).toBeCloseTo(started, 6);
            expect(others.world).toBeCloseTo(world, 6);
            expect(others).toMatchObject({ id, leaving: false, step });
            expect(still).toBe(true);
        }

        page = id;
    }
});
