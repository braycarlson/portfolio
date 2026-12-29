import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { load_program } from '../scenes/programs';
import { Evening, read_loud, type Played, type Seen } from './club';
import { compare, list_levels, read_apart, read_worst, type Listening, type Table } from './ears';
import house from '../sound/house.json';
import type { Cue, Kind, Sheet } from '../sound/cue';

const AHEAD = 0.0105;
const CATCH_UP = 0.004;
const CUT_MOST = 0.2;
const DELAY_MOST = 0.125;
const EARLY_MOST = 0.02;
const EDGE = 0.3;
const LATENCY = 0.048;
const LATENCY_SLOW = 0.25;
const LOOP_WALK = 16 * 60 / 84;
const NEAR = 0.03;
const OPENS_MOST = 6;
const PAGE_IDS = Object.freeze(PAGES.map(({ id }) => id));
const QUIET = 0.01;
const RESTARTS_MOST = 2;
const SECONDS = 51;
const SHORT = 1.5;
const SLOW_SECONDS = 21;
const START_MOST = 0.04;

interface Book {
    readonly sheet: Sheet;
    readonly table: Table;
}

afterAll(() => { mock.restore(); });

async function open_book(id: string): Promise<Book> {
    assert(id.length > 0, 'the page id is empty');

    const { sheet, source } = await load_program(id);

    return { sheet, table: { ...house, ...source.table } };
}

function find_other(id: string): string {
    assert(id.length > 0, 'the page id is empty');

    const other = PAGE_IDS.find((page) => page !== id);
    assert(other !== undefined, 'there is no other page');

    return other;
}

function is_whole({ clip, source }: Played): boolean {
    assert(clip.long > clip.lead, 'the clip is not longer than its lead');
    assert(source.from >= 0, 'the start offset of the source is negative');

    return source.from < clip.from + clip.lead + 1e-6;
}

function list_clips(cues: readonly Cue[], wanted: Kind): readonly string[] {
    assert(cues.length > 0, 'the list of cues is empty');
    assert(wanted.length > 0, 'the cue kind is empty');

    return cues.filter(({ kind }) => kind === wanted).flatMap(({ clips }) => clips);
}

function expect_heard(listening: Listening, start_late: number): void {
    assert(listening.played.length > 0, 'the list of played sounds is empty');
    assert(start_late >= 0, 'the allowed delay at the start is negative');

    const { due, matches, strays } = compare(listening);
    const first = at(listening.seen, 0).at;

    expect(matches.map(({ due: { name } }) => name)).toEqual(due.map(({ name }) => name));
    expect(strays).toEqual([]);

    for (const { due: { when }, late } of matches) {
        const spent = Math.max(0, when - first);

        expect(late).toBeGreaterThan(-EARLY_MOST);
        expect(late).toBeLessThan(Math.max(EARLY_MOST, start_late - spent * CATCH_UP));
    }
}

function expect_ends(listening: Listening): void {
    assert(listening.played.length > 0, 'the list of played sounds is empty');

    for (const { due: { cue }, sound: { begins, source } } of compare(listening).matches) {
        expect(source.ends).toBeLessThan(Infinity);
        expect(source.ends).toBeLessThanOrEqual(begins + cue.long + EARLY_MOST);
    }
}

function find_long(cues: readonly Cue[]): number {
    assert(cues.length > 0, 'the list of cues is empty');

    const ends = cues
        .filter(({ every }) => every > 0)
        .filter(({ rounds }) => Number.isFinite(rounds))
        .map(({ every, from, rounds }) => from + every * (rounds + 1) + OPENS_MOST);
    const long = Math.max(SECONDS, ...ends);
    assert(long < 120, 'the listening time is not less than 120 seconds');

    return long;
}

function expect_levels(listening: Listening): void {
    assert(listening.played.length > 0, 'the list of played sounds is empty');

    const levels = list_levels(listening);

    expect(levels.length).toBeGreaterThan(0);

    for (const [loud, wanted] of levels) {
        expect(loud ?? 0).toBeCloseTo(wanted ?? 1, 1);
        expect((wanted ?? 0) * (loud ?? 0) === 0).toBe(wanted === 0);
    }
}

describe.each(PAGE_IDS)('the sound of %s', (id) => {
    test('matches the due cues of the picture without additional sounds', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const { sheet, table } = await open_book(id);

        for (const [step, cues] of sheet.entries()) {
            const seen = await evening.visit({ id, seconds: find_long(cues), step });
            const played = evening.list_played();
            const listening = { cues, latency: LATENCY, played, seen, table };
            expect_heard(listening, DELAY_MOST);
            expect_ends(listening);
            expect_levels(listening);

            expect(read_apart(listening, 5)).toBeLessThan(NEAR);
        }
    });

    test('starts in the middle of a step after wake and is silent before', async () => {
        const { sheet, table } = await open_book(id);

        for (const [step, cues] of sheet.entries()) {
            for (const seconds of [3.1, 7.3, 11.9]) {
                const evening = await Evening.open(LATENCY);
                await evening.visit({ id, seconds, step });

                expect(evening.context.sung).toEqual([]);

                await evening.sound.wake();
                const seen = evening.stay({ seconds: 16 });
                const played = evening.list_played();
                const listening = { cues, latency: LATENCY, played, seen, table };
                expect_heard(listening, START_MOST);
                expect_levels(listening);

                expect(read_apart(listening, 15)).toBeLessThan(NEAR);
            }
        }
    });

    test('the clips start at full gain and short effects are not cut', async () => {
        for (const latency of [LATENCY, LATENCY_SLOW]) {
            const evening = await Evening.open(latency);
            await evening.sound.wake();
            const { sheet, table } = await open_book(id);

            for (const step of sheet.keys()) await evening.visit({ id, seconds: 12, step });

            const effects = list_clips(sheet.flat(), 'effect')
                .filter((name) => (table[name]?.long ?? 0) < SHORT);
            const played = evening.list_played().filter(({ source }) => !source.loop);
            const cut = played.filter(({ name }) => effects.includes(name))
                .filter((sound) => !is_whole(sound));

            expect(cut.map(({ name }) => name)).toEqual([]);

            for (const { begins, name, way } of played.filter(is_whole)) {
                const { gain } = at(way, 1);
                const share = gain.read_at(begins) / gain.read_at(begins + 2);

                expect({ name, share: Math.min(share, 0.99) }).toEqual({ name, share: 0.99 });
            }
        }
    });

    test('is scheduled at least 10 ms before it starts', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const { sheet } = await load_program(id);

        for (const [step, cues] of sheet.entries()) {
            const [first] = await evening.visit({ id, seconds: 12, step });
            const beds = list_clips(cues, 'bed');
            const late = evening.list_played()
                .filter(({ asked }) => asked >= (first?.at ?? 0))
                .filter(({ name }) => !beds.includes(name))
                .filter(({ clip, source }) => source.from < clip.from + 1e-6)
                .filter(({ asked, source }) => source.begins < asked + AHEAD);

            expect(late.map(({ name }) => name)).toEqual([]);
        }
    });

    test('is complete with an output latency of 250 ms', async () => {
        const evening = await Evening.open(LATENCY_SLOW);
        await evening.sound.wake();
        const { sheet, table } = await open_book(id);

        for (const [step, cues] of sheet.entries()) {
            const seen = await evening.visit({ id, seconds: SLOW_SECONDS, step });
            const played = evening.list_played();
            const { due, matches } = compare({ cues, latency: LATENCY_SLOW, played, seen, table });
            const { at: from } = at(seen, 0);

            expect(matches.map(({ due: { name } }) => name)).toEqual(due.map(({ name }) => name));
            expect(read_worst(matches, from)).toBeLessThan(LATENCY_SLOW + START_MOST);
            expect(read_worst(matches, from + LATENCY_SLOW)).toBeLessThan(DELAY_MOST + EARLY_MOST);
        }
    });

    test('the gain is 0 where a clip starts late or is cut off', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const { sheet } = await load_program(id);

        for (const seconds of [2.2, 5.3, 9.7]) {
            for (const step of sheet.keys()) await evening.visit({ id, seconds, step });

            await evening.visit({ id: find_other(id), seconds: 1.5, step: 0 });
        }

        const now = evening.context.time;

        for (const { clip, name, source, way } of evening.list_played()) {
            const { begins, ends, from, loop } = source;
            const whole = source.find_when(clip.from + clip.long);
            const cut = ends < Math.min(now, whole - EARLY_MOST);
            const late = loop || from > clip.from + EARLY_MOST;

            expect({ loud: late ? read_loud(way, begins) : 0, name }).toEqual({ loud: 0, name });
            expect(cut ? read_loud(way, ends) : 0).toBeLessThan(QUIET);
        }
    });
});

describe('Sound', () => {
    test('leaving a page ends its sounds and does not end the room tone', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        await evening.visit({ id: 'explicit-limits', seconds: 12, step: 0 });

        const left = evening.context.time;
        await evening.visit({ id: 'power-of-ten', seconds: 6, step: 0 });

        const played = evening.list_played();
        const old = played.filter(({ page }) => page === 'explicit-limits');
        const room = played.filter(({ name }) => ['air', 'murmur'].includes(name));

        expect(old.length).toBeGreaterThan(3);
        expect(Math.max(...old.map(({ source }) => source.ends))).toBeLessThan(left + 1);
        expect(old.flatMap(({ way }) => way.slice(0, 5).flatMap(({ goals }) => goals))).toEqual([]);
        expect(room.map(({ name }) => name)).toEqual(['air', 'murmur']);
        expect(room.map(({ source }) => source.ends)).toEqual([Infinity, Infinity]);
    });

    test('a bed loops inside the limits of its clip', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();

        for (const id of PAGE_IDS) {
            const { sheet } = await load_program(id);

            for (const step of sheet.keys()) await evening.visit({ id, seconds: 3, step });
        }

        const loops = evening.list_played().filter(({ source }) => source.loop);

        expect(loops.length).toBeGreaterThan(5);

        for (const { clip, source, way } of loops) {
            const { gain } = at(way, 1);

            expect(source.loopStart).toBe(clip.from);
            expect(source.loopEnd).toBe(clip.from + clip.long);
            expect(gain.read_at(source.begins + 0.2)).toBeLessThan(0.2);
        }
    });

    test('an effect becomes quieter when it is repeated', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        await evening.visit({ id: 'zero-copy', seconds: 20, step: 2 });

        const steps = evening.list_played().filter(({ name }) => name.startsWith('step-'));
        const levels = steps.map(({ source, way }) => at(way, 1).gain.read_at(source.begins + 0.1));

        expect(levels.length).toBeGreaterThan(20);
        expect(at(levels, 0)).toBe(1);
        expect(levels.every((level, index) => level <= (levels[index - 1] ?? 1))).toBe(true);
        expect(at(levels, 20)).toBeLessThan(0.5);
    });

    test('the music stops with the scene and continues at the same position', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const [stops, goes] = [3.7, 12.2];
        const seen = await evening.visit({
            frozen: [stops, goes],
            id: 'assertions',
            seconds: 30,
            step: 2,
        });
        const walks = evening.list_played().filter(({ name }) => name.startsWith('walk'));
        const frames = seen.map(({ at: now, moment }) => ({
            now,
            place: moment.world % LOOP_WALK,
            since: moment.since,
            walk: walks
                .filter(({ source }) => source.ends > now - LATENCY)
                .findLast(({ source }) => source.begins <= now - LATENCY),
        }));
        const silent = frames.filter(({ since }) => (
            Math.min(since - stops - 0.25, goes - since) > 0
        ));
        const played = frames
            .filter(({ since }) => Math.max(stops - since, since - goes - 0.6) > 0)
            .filter(({ place }) => Math.min(place, LOOP_WALK - place) > 0.2);

        expect(silent.length).toBeGreaterThan(400);
        expect(silent.filter(({ walk }) => walk)).toEqual([]);
        expect(played.length).toBeGreaterThan(1000);

        for (const { now, place, walk } of played) {
            assert(walk !== undefined, 'no clip of the bass line is playing');

            const { clip, source } = walk;
            const heard = source.find_when(clip.from + clip.lead + place) + LATENCY;

            expect(Math.abs(heard - now)).toBeLessThan(DELAY_MOST);
        }
    });

    test('restarts the music when the step restarts', async () => {
        const id = 'static-memory-allocation';
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        await evening.visit({ id, seconds: 11, step: 2 });

        const now = evening.context.time;
        const { sheet, table } = await open_book(id);
        const cues = at(sheet, 2);
        const seen = await evening.visit({ id, seconds: 12, step: 2 });
        const played = evening.list_played();
        const music = list_clips(cues, 'music');
        const old = played.filter(({ name }) => music.includes(name))
            .filter(({ asked }) => asked < now)
            .filter(({ source }) => source.ends > now);
        const fades = old.map(({ way }) => read_loud(way, now + 0.12) / read_loud(way, now - 0.05));

        expect(old.length).toBeGreaterThan(1);
        expect(Math.min(...fades)).toBeGreaterThan(0.1);
        expect(Math.max(...old.map(({ source }) => source.ends))).toBeLessThan(now + 1);
        expect_heard({ cues, latency: LATENCY, played, seen, table }, DELAY_MOST);
    });

    test('is synchronous with the picture again after a stall of 2 seconds', async () => {
        for (const id of PAGE_IDS) {
            const evening = await Evening.open(LATENCY);
            await evening.sound.wake();
            const { sheet, table } = await open_book(id);

            for (const [step, cues] of sheet.entries()) {
                const seen = await evening.visit({ hangs: 4, id, seconds: 24, step });
                const played = evening.list_played();
                const listening = { cues, latency: LATENCY, played, seen, table };

                expect(read_apart(listening, 3)).toBeLessThan(NEAR);
            }
        }
    });

    test.each([
        [0.4, 1.1],
        [2.3, 4.9],
        [4, 7],
        [6.1, 13.3],
    ])('restarts in sync after a pause of the audio clock from %p to %p', async (from, until) => {
        for (const id of PAGE_IDS) {
            const evening = await Evening.open(LATENCY);
            await evening.sound.wake();
            const { sheet, table } = await open_book(id);

            for (const [step, cues] of sheet.entries()) {
                const unplugged = [from, until] as const;
                const seen = await evening.visit({ id, seconds: until + 17, step, unplugged });
                const rest = seen.filter(({ moment }) => moment.since >= until);
                const { at: goes } = at(rest, 0);
                const all = evening.list_played();
                const old = all.filter(({ asked }) => asked <= goes);
                const played = all.filter(({ asked }) => asked > goes);
                const listening = { cues, latency: LATENCY, played, seen: rest, table };
                const ends = Math.max(...old.map(({ source }) => source.ends));

                expect(ends).toBeLessThan(goes + CUT_MOST);
                expect_heard(listening, DELAY_MOST);
                expect(read_apart(listening, 3)).toBeLessThan(NEAR);
            }
        }
    });

    test('restarts the music at most twice at 12 frames per second', async () => {
        for (const id of PAGE_IDS) {
            const evening = await Evening.open(LATENCY);
            await evening.sound.wake();
            const { sheet } = await load_program(id);
            const step = sheet.length - 1;
            await evening.visit({ frame: 1 / 12, id, seconds: 60, step });

            for (const cue of at(sheet, step).filter(({ kind }) => kind === 'music')) {
                const starts = evening.list_played().filter(({ name }) => cue.clips.includes(name));
                const rounds = cue.every > 0 ? Math.ceil(60 / cue.every) : 1;

                expect(starts.length).toBeLessThanOrEqual(rounds + RESTARTS_MOST);
            }
        }
    });

    test('plays no effects when the page is still', async () => {
        for (const id of PAGE_IDS) {
            const evening = await Evening.open(LATENCY);
            await evening.sound.wake();
            const { sheet } = await load_program(id);

            for (const [step, cues] of sheet.entries()) {
                const before = evening.context.sung.length;
                await evening.visit({ id, seconds: 14, step, still: true });
                const names = evening.list_played().slice(before).map(({ name }) => name);
                const others = [...list_clips(cues, 'bed'), ...list_clips(cues, 'music')];

                expect(names.filter((name) => !others.includes(name))).toEqual([]);
            }
        }
    });

    test('unloads old pages and plays them again after a new prepare', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const [first] = PAGE_IDS;
        assert(first !== undefined, 'the first page is missing');

        for (const id of [...PAGE_IDS.slice(0, 6), at(PAGE_IDS, 1)]) {
            const before = evening.list_played().length;
            await evening.visit({ id, seconds: 6, step: 0 });
            const fresh = evening.list_played().slice(before);

            expect(fresh.some(({ page }) => page === id)).toBe(true);
        }

        const before = evening.list_played().length;
        await evening.visit({ id: first, lost: true, seconds: 6, step: 0 });

        expect(evening.list_played().slice(before)).toEqual([]);
    });

    test('does not unload the current page', async () => {
        const evening = await Evening.open(LATENCY);
        await evening.sound.wake();
        const id = 'assertions';
        await evening.visit({ id, seconds: 6, step: 0 });

        for (const other of PAGE_IDS.slice(6, 12)) await evening.sound.prepare(other);

        const seen: readonly Seen[] = await evening.visit({ id, lost: true, seconds: 6, step: 1 });
        const fresh = evening.list_played().filter(({ asked }) => asked >= at(seen, 0).at - EDGE);

        expect(fresh.some(({ page }) => page === id)).toBe(true);
    });
});
