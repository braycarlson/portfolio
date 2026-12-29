import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { BEAT, TUNES } from '../band/groove';
import { PAGES } from '../content';
import { read_score } from '../scenes/control-plane/score';
import { read_valves } from '../scenes/dimensionality/valves';
import { EMPTY } from '../scenes/explicit-limits/pour';
import { POURS } from '../scenes/explicit-limits/pours';
import { read_machine, read_press } from '../scenes/logical-interfaces/machine';
import { advance_bus, RIDE_NONE } from '../scenes/make-the-roads-bigger/traffic';
import { read_beam } from '../scenes/nouns-and-verbs/beam';
import { CASES, Rack } from '../scenes/nouns-and-verbs/rack';
import { PIECES } from '../scenes/power-of-ten/playing';
import { ANSWERS, TAP_AT } from '../scenes/primary-colors/answers';
import { LINES } from '../scenes/primary-colors/sketch';
import { load_program } from '../scenes/programs';
import { PULLED_FROM } from '../scenes/zero-dependencies/parts';
import { read_cue } from '../scenes/zero-dependencies/power';
import { MARKS, read_tab } from '../scenes/zero-technical-debt/tab';
import { list_frames, FRAME } from './chance';
import { read_long } from './club';
import house from '../sound/house.json';
import house_address from '../sound/house.webm?url';
import type { ClipEntry } from '../sound/clips';
import type { Cue } from '../sound/cue';

const NEAR = 0.03;
const TOUCHES = Object.freeze([
    'lift',
    'needle',
    'room',
    'sweep-1',
    'sweep-2',
    'tap-1',
    'tap-2',
    'tap-3',
    'tap-4',
]);

type Table = Readonly<Record<string, ClipEntry>>;

interface Wanted {
    readonly name: string;
    readonly page: string;
    readonly seconds: number;
    readonly step: number;
}

async function find_cue({ name, page, step }: Wanted): Promise<readonly [Cue, Table]> {
    assert(name.length > 0, 'the cue name is empty');
    assert(page.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');

    const { sheet, source } = await load_program(page);
    const cue = at(sheet, step).find((other) => other.name === name);
    assert(cue !== undefined, `the step has no cue called ${name}`);

    return [cue, source.table];
}

async function list_marks(wanted: Wanted): Promise<readonly number[]> {
    assert(wanted.seconds > 0, 'the number of seconds is not positive');

    const [cue, table] = await find_cue(wanted);
    const count = cue.every > 0 ? Math.ceil(wanted.seconds / cue.every) + 1 : 1;
    const marks = Array.from({ length: Math.min(count, cue.rounds) }, (_, round) => {
        const clip = table[at(cue.clips, round % cue.clips.length)];
        assert(clip !== undefined, `there is no clip for ${wanted.name}`);

        return (clip.marks ?? [0])
            .filter((mark) => mark < cue.long)
            .map((mark) => cue.from + round * cue.every + mark);
    });

    return marks.flat().filter((mark) => mark >= 0).filter((mark) => mark < wanted.seconds);
}

function count_drawn(clock: number): number {
    assert(clock >= 0, 'the clock is negative');

    const { drawn } = read_tab(1, clock);
    assert(drawn.length === MARKS, 'the number of drawn marks is incorrect');

    return drawn.filter(([, to]) => to === 1).length;
}

function expect_same(heard: readonly number[], seen: readonly number[]): void {
    assert(heard.length > 0, 'the list of heard times is empty');
    assert(seen.length > 0, 'the list of seen times is empty');

    const sorted = [...new Set(seen)].sort((one, other) => one - other);

    expect(heard.length).toBe(sorted.length);

    for (const [index, mark] of heard.entries()) {
        expect(Math.abs(mark - at(sorted, index))).toBeLessThan(NEAR);
    }
}

function find_change(from: number, is_changed: (time: number) => boolean): number {
    assert(from >= 0, 'the start time is negative');
    assert(typeof is_changed === 'function', 'the is_changed callback is not a function');

    const frames = list_frames(10, 0.005).map((time) => from + time);
    const change = frames.find((time) => (
        [time, time + 0.01, time + 0.02].every((moment) => is_changed(moment))
    ));
    assert(change !== undefined, 'no change was found');

    return change;
}

function turn(rack: Rack, step: number, since: number): void {
    assert(rack.sorted <= 1, 'the sorted share of the rack is greater than 1');
    assert(step > 0, 'the step index is not positive');
    assert(since >= 0, 'the elapsed time is negative');

    rack.advance({ aspect: 1.8, lean: [0, 0], since, spent: FRAME, started: since, step });
}

describe.each(PAGES.map(({ id, steps }) => [id, steps.length] as const))(
    'the cue sheet of %s',
    (page, steps) => {
        test('has a bed cue and unique cue names for each step', async () => {
            const { sheet } = await load_program(page);

            expect(sheet.length).toBe(steps);

            for (const cues of sheet) {
                const names = cues.map(({ name }) => name);

                expect(cues.some(({ kind }) => kind === 'bed')).toBe(true);
                expect(new Set(names).size).toBe(names.length);
            }
        });

        test('uses only existing clips and all clips of the page', async () => {
            const { sheet, source: { table } } = await load_program(page);
            const asked = sheet.flat().flatMap(({ clips }) => clips);
            const missing = asked.filter((name) => !(name in table)).filter((name) => (
                !(name in house)
            ));

            expect(missing).toEqual([]);
            expect(Object.keys(table).filter((name) => !asked.includes(name))).toEqual([]);
        });
    },
);

describe('the recordings', () => {
    test('contain the clips one after the other without overlaps', async () => {
        const programs = await Promise.all(PAGES.map(({ id }) => load_program(id)));
        const sources = programs.map(({ source }) => source);

        for (const { address, table } of [...sources, { address: house_address, table: house }]) {
            const clips = Object.values(table).sort((one, other) => one.from - other.from);
            const long = read_long(await Bun.file(address).arrayBuffer());

            for (const [index, { from, lead, long: clip_long }] of clips.entries()) {
                expect(from).toBeGreaterThan(0);
                expect(lead).toBeGreaterThanOrEqual(0);
                expect(clip_long).toBeGreaterThan(lead);
                expect(from + clip_long).toBeLessThan(clips[index + 1]?.from ?? long);
            }
        }
    });

    test('the clips of the house recording are used by the pages or by touches', async () => {
        const programs = await Promise.all(PAGES.map(({ id }) => load_program(id)));
        const asked = programs.flatMap(({ sheet }) => sheet.flat()).flatMap(({ clips }) => clips);

        expect(Object.keys(house).filter((name) => (
            !asked.includes(name) && !TOUCHES.includes(name)
        ))).toEqual([]);
    });
});

describe('the sounds of the players', () => {
    test.each([
        ['ten', 0],
        ['practice', 1],
        ['play', 2],
    ] as const)('the pianist presses the keys in time with the sound: %s', async (name, step) => {
        const { breath, long, presses } = at(PIECES, step);
        const heard = await list_marks({ name, page: 'power-of-ten', seconds: long, step });

        expect_same(heard, presses.map(({ from }) => breath + from));
    });

    test.each([
        ['biodigital-jazz', 'drums', 0, 2, 0],
        ['static-memory-allocation', 'drums', 2, 2, 0.3],
        ['static-memory-allocation', 'stop', 1, 1, 0.3],
        ['static-memory-allocation', 'count', 0, 0, 6.8],
    ] as const)('the drummer matches the sound on %s: %s', async (page, name, step, tune, from) => {
        const { beats, kick, left } = at(TUNES, tune);
        const seconds = from + beats * BEAT;
        const seen = kick.length > 0 ? kick : left.map(({ beat }) => beat);
        const heard = await list_marks({ name, page, seconds, step });

        expect_same(heard, seen.map((beat) => from + beat * BEAT));
    });

    test('the trumpeter changes the valves in time with the notes', async () => {
        const page = 'dimensionality';
        const opening = await list_marks({ name: 'opening', page, seconds: 40, step: 0 });
        const choices = await list_marks({ name: 'choices', page, seconds: 40, step: 0 });
        const listeners = await list_marks({ name: 'listeners', page, seconds: 40, step: 1 });

        for (const [step, marks] of [[0, [...opening, ...choices]], [1, listeners]] as const) {
            for (const mark of marks) {
                expect(read_valves(step, mark + NEAR).late).toBeLessThan(NEAR * 2);
            }

            const changes = list_frames(39.5).filter((time) => (
                read_valves(step, time).row !== read_valves(step, time + FRAME).row
            ));
            const silent = changes.filter((time) => (
                !marks.some((mark) => Math.abs(mark - time) < NEAR)
            ));

            expect(changes.length).toBeGreaterThan(50);
            expect(silent).toEqual([]);
        }
    });

    test('the conductor nods when the players start to play', async () => {
        const page = 'control-plane';
        const cues = await list_marks({ name: 'cue', page, seconds: 15, step: 0 });
        const pages = await list_marks({ name: 'page', page, seconds: 9, step: 1 });
        const races = await list_marks({ name: 'race', page, seconds: 12, step: 2 });

        expect(cues.length).toBe(16);

        for (const [step, marks] of [[0, cues], [1, pages], [2, races]] as const) {
            const first = at(marks, 0);

            expect(read_score(step, first).nod).toBeGreaterThan(0.95);
            expect(read_score(step, first - 0.15).nod).toBeLessThan(0.05);
        }

        for (const mark of cues) expect(read_score(0, mark).nod).toBeGreaterThan(0.95);
    });

    test('the pencil of the conductor draws its marks in time with the sound', async () => {
        const page = 'control-plane';

        for (const [index, name] of ['tick-1', 'tick-2', 'tick-3', 'tick-4'].entries()) {
            const [mark] = await list_marks({ name, page, seconds: 12, step: 2 });

            expect(at(read_score(2, mark ?? 0).ticks, index)).toBeLessThan(0.05);
            expect(at(read_score(2, (mark ?? 0) + 0.2).ticks, index)).toBeGreaterThan(0.95);
        }

        const [rub] = await list_marks({ name: 'rub', page, seconds: 12, step: 2 });

        expect(read_score(2, rub ?? 0).fixed).toBeLessThan(0.05);
        expect(read_score(2, (rub ?? 0) + 0.25).fixed).toBeGreaterThan(0.95);
    });

    test('the lines of the pen, the tap and the answers match their cues', async () => {
        const page = 'primary-colors';
        const lines = await list_marks({ name: 'pen', page, seconds: 10, step: 0 });
        const tap = await list_marks({ name: 'tap', page, seconds: 10, step: 2 });
        const answers = await list_marks({ name: 'answers', page, seconds: 10, step: 2 });

        expect_same(lines, LINES.map(({ from }) => from));
        expect_same(tap, [TAP_AT]);
        expect_same(answers, ANSWERS.map(({ after }) => TAP_AT + after));
    });
});

describe('the sounds of the machines', () => {
    test.each([0, 1, 2])('the tune sounds while the jukebox plays, step %d', async (step) => {
        const page = 'logical-interfaces';
        const [cue] = await find_cue({ name: 'tune', page, seconds: 1, step });
        const starts = await list_marks({ name: 'tune', page, seconds: 60, step });

        for (const time of list_frames(60, 0.05)) {
            const near = starts.some((start) => (
                Math.min(Math.abs(time - start), Math.abs(time - start - cue.long)) < 0.3
            ));

            if (near) continue;

            const sung = starts.some((start) => time >= start && time < start + cue.long);

            expect(read_machine(step, time).playing > 0.5).toBe(sung);
        }
    });

    test('a button clicks when it is pressed', async () => {
        const page = 'logical-interfaces';

        for (const [name, step] of [
            ['press-1', 0],
            ['press-2', 1],
            ['press-3', 2],
            ['press-1', 2],
        ] as const) {
            const [mark] = await list_marks({ name, page, seconds: 15, step });

            expect(read_press(step, mark ?? 0).push).toBeGreaterThan(0.95);
            expect(read_press(step, (mark ?? 0) - 0.2).push).toBeLessThan(0.05);
        }
    });

    test('the needle lands at the mark of each load cue', async () => {
        const page = 'logical-interfaces';

        for (const [name, step] of [['load-1', 0], ['load-2', 1], ['load-4', 2]] as const) {
            const [mark] = await list_marks({ name, page, seconds: 15, step });

            expect(read_machine(step, (mark ?? 0) + NEAR).needle).toBeGreaterThan(0.95);
            expect(read_machine(step, (mark ?? 0) - 0.4).needle).toBeLessThan(0.8);
        }
    });

    test('the parts lose and regain power in time with their sounds', async () => {
        const marks = await list_marks({
            name: 'pulled',
            page: 'zero-dependencies',
            seconds: 13,
            step: 1,
        });
        const [first, ...others] = marks.map((mark) => mark - PULLED_FROM);
        assert(first !== undefined, 'the mark of the pulled plug is missing');

        expect(read_cue(1, first).pulled).toBeLessThan(0.05);
        expect(read_cue(1, first + 0.25).pulled).toBeGreaterThan(0.95);
        expect_same(others.slice(0, 4), [
            find_change(3, (time) => read_cue(1, time).amp < 0.5),
            find_change(3, (time) => read_cue(1, time).mike < 0.5),
            find_change(3, (time) => read_cue(1, time).lens < 0.5),
            find_change(3, (time) => read_cue(1, time).letters.includes(0)),
        ]);
        expect(read_cue(1, at(others, 4)).pulled).toBeLessThan(0.05);
        expect_same(others.slice(5, 8), [
            find_change(8, (time) => read_cue(1, time).amp > 0.5),
            find_change(8, (time) => read_cue(1, time).mike > 0.5),
            find_change(8, (time) => read_cue(1, time).letters.includes(1)),
        ]);
    });

    test('the brakes sound less than 1 second after the bus stops', async () => {
        const [stop] = await list_marks({
            name: 'bus',
            page: 'make-the-roads-bigger',
            seconds: 20,
            step: 2,
        });
        const goal = list_frames(20).reduce((ride) => advance_bus(ride, true, FRAME), RIDE_NONE);
        let clock = 0;
        let ride = RIDE_NONE;

        while (goal.along - ride.along > 1) {
            ride = advance_bus(ride, true, FRAME);
            clock += FRAME;
        }

        expect((stop ?? 0) - clock).toBeGreaterThan(0);
        expect((stop ?? 0) - clock).toBeLessThan(1);
    });
});

describe('the sounds of small objects', () => {
    test('the spill starts when the glass is full and ends when the pour stops', async () => {
        const { rate, stop } = at(POURS, 0);
        const [full, empty] = await list_marks({
            name: 'spill',
            page: 'explicit-limits',
            seconds: 16,
            step: 0,
        });
        const rim = 7.5;
        const starts = (full ?? 0) - (rim - EMPTY) / rate;

        expect(Math.abs((empty ?? 0) - stop)).toBeLessThan(NEAR);
        expect(starts).toBeGreaterThan(at(POURS, 0).from);
        expect(starts).toBeLessThan(at(POURS, 0).from + 0.4);
    });

    test('the sounds of the glass and of the chalk match their movements', async () => {
        const page = 'zero-technical-debt';
        const drinks = await list_marks({ name: 'drink', page, seconds: 60, step: 0 });
        const chalk = await list_marks({ name: 'chalk', page, seconds: 60, step: 0 });

        for (const [index, mark] of drinks.entries()) {
            const way = index % 2 === 0 ? 1 : -1;

            expect(read_tab(0, mark).drink).toBeLessThan(0.15);
            expect(read_tab(0, mark + way * 0.55).drink).toBeGreaterThan(0.95);
        }

        const drawn = list_frames(60).filter((time) => (
            read_tab(0, time).reach < 0.5 && read_tab(0, time + FRAME).reach >= 0.5
        ));

        expect(chalk.length).toBe(drawn.length);

        for (const [index, mark] of chalk.entries()) {
            expect(mark - at(drawn, index)).toBeGreaterThan(0);
            expect(mark - at(drawn, index)).toBeLessThan(0.5);
            expect(read_tab(0, mark).stroke).toBeLessThan(0.05);
        }
    });

    test('the board is full at the first mark of the swarm cue', async () => {
        const page = 'zero-technical-debt';
        const [full] = await list_marks({ name: 'swarm', page, seconds: 10, step: 1 });

        expect(count_drawn((full ?? 0) + NEAR)).toBe(MARKS);
        expect(count_drawn((full ?? 0) - 0.25)).toBeLessThan(MARKS);
    });

    test('each chalk stroke of the interest sounds when it starts', async () => {
        const page = 'zero-technical-debt';
        const [, , ...heard] = await list_marks({ name: 'swarm', page, seconds: 10, step: 1 });

        const written = list_frames(10).filter((time) => {
            const [now, soon] = [read_tab(1, time), read_tab(1, time + FRAME)];

            const starts = now.stroke === 0 || now.mark < soon.mark;

            return starts && soon.reach > 0.9 && soon.stroke > 0;
        });

        expect(heard.length).toBe(10);
        expect(written.length).toBe(heard.length);

        for (const [index, mark] of heard.entries()) {
            expect(Math.abs(at(written, index) - mark)).toBeLessThan(FRAME * 1.5);
        }
    });

    test('the sounds of the payment match the chalk, the coin and the hand', async () => {
        const page = 'zero-technical-debt';
        const marks = await list_marks({ name: 'paid', page, seconds: 8.6, step: 2 });
        const [writes, tossed, lands, wipes, sweeps] = marks;

        expect(read_tab(2, writes ?? 0).stroke).toBeLessThan(0.05);
        expect(read_tab(2, (writes ?? 0) + 0.4).stroke).toBeGreaterThan(0.95);
        expect(read_tab(2, tossed ?? 0).coin).toBeCloseTo(0, 1);
        expect(read_tab(2, lands ?? 0).coin).toBeCloseTo(1, 1);
        expect(read_tab(2, wipes ?? 0).stroke).toBeLessThan(0.05);
        expect(read_tab(2, (wipes ?? 0) + 0.5).stroke).toBeGreaterThan(0.95);
        expect(read_tab(2, sweeps ?? 0).sweep).toBeGreaterThan(0.9);
        expect(read_tab(2, sweeps ?? 0).pull).toBeLessThan(0.05);
        expect(read_tab(2, (sweeps ?? 0) + 0.5).pull).toBeGreaterThan(0.95);
    });

    test('the flashlight moves to the next stop at the mark of each beam cue', async () => {
        const page = 'nouns-and-verbs';
        const rack = new Rack();
        const cat = [20, 2, 0] as const;

        for (let stop = 0; stop <= CASES; stop += 1) {
            const [mark] = await list_marks({ name: `beam-${stop}`, page, seconds: 10, step: 0 });
            const from = read_beam((mark ?? 0) - 0.6 - 0.2, rack, cat).goal;
            const to = read_beam((mark ?? 0) - 0.6 + 0.2, rack, cat).goal;

            expect(read_beam((mark ?? 0) - 0.6, rack, cat).stop).toBe(stop);
            expect(Math.hypot(from[0] - to[0], from[1] - to[1])).toBeGreaterThan(1);
        }
    });

    test.each([1, 2])('a case sounds when it has turned, step %d', async (step) => {
        const page = 'nouns-and-verbs';
        const cases = Array.from({ length: CASES }, (_, index) => index);
        const rack = new Rack();
        const turned = new Map<number, number>();

        if (step === 2) {
            for (const since of list_frames(6)) turn(rack, 1, since);
        }

        for (const since of list_frames(9)) {
            turn(rack, step, since);

            for (const index of cases) {
                if (turned.has(index)) continue;
                if (rack.read(index).turned < step - 0.01) continue;

                turned.set(index, since);
            }
        }

        const heard = await Promise.all(cases.map((index) => (
            list_marks({ name: `case-${index + 1}`, page, seconds: 9, step })
        )));

        expect_same(heard.flat(), [...turned.values()]);
    });
});
