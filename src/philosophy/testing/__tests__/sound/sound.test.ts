import { afterEach, beforeEach, describe, expect, mock, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../../content';
import type { Moment, Sprite } from '../../engine/moment';
import { SHEETS } from '../../engine/sheets';
import { create_view } from '../../engine/view';
import type { Now } from '../../engine/watch';
import { find_family } from '../../sound/clips';
import { LIBRARY } from '../../sound/library';
import { find_place } from '../../sound/score';
import { Sound } from '../../sound/sound';
import { FakeContext, read_loud, type Played } from './device';
import { open_files, PACKS } from './files';
import { find_scene, list_moments } from './listen';

const DRIFT = 0.05;
const LOOPS_MOST = 6;
const RATE = 60;
const RATE_TOUR = 24;
const STAYS = 9;
const TURNS = 60;
const VOICES_MOST = 40;

const GROUNDS = Object.freeze([
    { ground: 'forest', id: 'start', name: 'step', step: 0 },
    { ground: 'effects', id: 'end-to-end', name: 'step', step: 0 },
    { ground: 'town', id: 'integration', name: 'step-wood', step: 2 },
    { ground: 'town', id: 'integration', name: 'paw-wood', step: 2 },
    { ground: 'forest', id: 'unit', name: 'jump', step: 1 },
    { ground: 'forest', id: 'unit', name: 'touchdown', step: 1 },
    { ground: 'effects', id: 'faults', name: 'jump', step: 1 },
    { ground: 'effects', id: 'mutation', name: 'touchdown', step: 2 },
    { ground: 'forest', id: 'start', name: 'paw', step: 0 },
    { ground: 'effects', id: 'end-to-end', name: 'paw', step: 0 },
    { ground: 'effects', id: 'pipeline', name: 'paw', step: 0 },
    { ground: 'mountains', id: 'coverage', name: 'paw-snow', step: 1 },
    { ground: 'forest', id: 'unit', name: 'land', step: 0 },
    { ground: 'effects', id: 'mutation', name: 'land', step: 2 },
    { ground: 'camp', id: 'evening', name: 'sit', step: 0 },
] as const);

interface Room {
    readonly context: FakeContext;
    readonly sound: Sound;
}

async function open_room(): Promise<Room> {
    const context = new FakeContext();
    const sound = await Sound.open(context as unknown as AudioContext, LIBRARY);
    await sound.wake();
    assert(context.state === 'running', 'the sound sleeps');
    assert(context.played.length === 0, 'something plays before anybody comes');

    return { context, sound };
}

async function visit(
    { context, sound }: Room,
    id: string,
    step: number,
    rate = RATE,
): Promise<void> {
    assert(context.state === 'running', 'the sound sleeps');
    assert(sound.read_glow() > 0, 'the sound is switched off');
    assert(id.length > 0, 'a page has a name');
    assert(step >= 0, 'the steps are counted from zero');
    assert(rate > 0, 'nothing moves');

    await sound.prepare(id);

    const scene = find_scene(id);

    for (const now of list_moments(id, step, rate, STAYS)) {
        sound.follow({ id, moment: scene.read(now), now });
        context.advance(1 / rate);
    }
}

function find_side({ camera }: Moment, { place }: Sprite, { aspect, left }: Now): number {
    assert(camera.tall > 0, 'the picture has no height');
    assert(place.length === 3, 'the thing is nowhere');
    assert(aspect > 0, 'the picture has no width');
    assert(Number.isFinite(left), 'the picture is nowhere');

    const { matrix } = create_view(camera, { aspect, center: [left, 0], lean: [0, 0] });
    const [across, ahead] = [0, 3].map((row) => (
        place.reduce((sum, value, axis) => sum + at(matrix, axis * 4 + row) * value, 0)
            + at(matrix, 12 + row)
    )) as [number, number];

    const side = across / ahead;
    assert(Number.isFinite(side), 'the thing is nowhere');

    return side;
}

function is_lantern({ frame, sheet }: Sprite): boolean {
    assert(sheet in SHEETS, 'nothing is drawn on this sheet');
    assert(frame < SHEETS[sheet].frames.length, 'nobody drew this picture');

    return Object.entries(SHEETS[sheet].names).some(([name, drawn]) => (
        drawn === frame && name.startsWith('lantern-')
    ));
}

function list_played({ context }: Room, name: string): readonly Played[] {
    assert(name.length > 0, 'a sound has a name');
    assert(context.played.length > 0, 'nothing was played');

    return context.played.filter((played) => find_family(played.name) === name);
}

async function settle(): Promise<void> {
    for (let turn = 0; turn < TURNS; turn += 1) await Promise.resolve();
}

beforeEach(() => { open_files(); });

afterEach(() => {
    mock.restore();
    vi.useRealTimers();
});

describe('the places', () => {
    test('the air comes slowly, goes on, and changes only with the place', async () => {
        const room = await open_room();
        await visit(room, 'unit', 0);
        await visit(room, 'unit', 1);
        await visit(room, 'boundaries', 0);

        const air = list_played(room, 'air');
        expect(air).toHaveLength(1);

        const { source, way } = at(air, 0);
        const open = read_loud(way, STAYS);
        expect(source.loop).toBe(true);
        expect(source.stops).toBe(Infinity);
        expect(read_loud(way, 0.1)).toBeLessThan(open / 4);
        expect(read_loud(way, STAYS * 2)).toBeCloseTo(open, 2);
    });

    test('from one place to the next the air crosses over and the old one ends', async () => {
        const room = await open_room();
        await visit(room, 'snapshots', 0);

        const crosses = room.context.currentTime;
        await visit(room, 'properties', 0);

        const air = list_played(room, 'air');
        expect(air.map(({ pack }) => pack)).toEqual(['forest', 'caves']);

        const [forest, caves] = [at(air, 0), at(air, 1)];
        const open = read_loud(caves.way, room.context.currentTime);
        expect(caves.asked).toBeCloseTo(crosses, 1);
        expect(forest.source.stops).toBeGreaterThan(crosses + 1);
        expect(forest.source.stops).toBeLessThan(crosses + 6);

        for (let passed = 0; passed <= 3; passed += 0.1) {
            const time = crosses + passed;
            const both = Math.hypot(read_loud(forest.way, time), read_loud(caves.way, time));
            expect(both).toBeGreaterThan(open * 0.6);
            expect(both).toBeLessThan(open * 1.1);
        }
    });

    test('the walls of every place give back as much as they get', async () => {
        const room = await open_room();

        for (const id of ['evening', 'fuzzing', 'mutation', 'smoke', 'unit']) {
            await visit(room, id, 0, RATE_TOUR);
        }

        expect(room.context.halls).toHaveLength(5);

        for (const { buffer, normalize } of room.context.halls) {
            assert(buffer !== null, 'the place has no walls');

            const power = [0, 1].reduce((sum, side) => (
                buffer.getChannelData(side).reduce((most, value) => most + value ** 2, sum)
            ), 0) / 2;

            expect(normalize).toBe(false);
            expect(power).toBeCloseTo(1, 3);
        }
    });

    test('a place is loaded once, forgotten when it is far away, and loaded again', async () => {
        const { sound } = await open_room();
        await sound.prepare('start');
        await sound.prepare('unit');
        await sound.prepare('fuzzing');
        expect(fetch).toHaveBeenCalledTimes(3);

        sound.keep(['fuzzing', 'integration']);
        await sound.prepare('fuzzing');
        expect(fetch).toHaveBeenCalledTimes(3);

        await sound.prepare('start');
        expect(fetch).toHaveBeenCalledTimes(4);
    });
});

describe('the effects', () => {
    test('nothing is played outside of its clip, and nothing plays for ever', async () => {
        for (const id of ['load', 'pipeline', 'simulation', 'unit']) {
            const room = await open_room();

            for (const step of [0, 1]) await visit(room, id, step);

            for (const { name, pack, source } of room.context.played) {
                const clip = PACKS[pack]?.table[name];
                assert(clip !== undefined, 'nobody recorded this');

                const [begins, ends] = source.loop
                    ? [source.loopStart, source.loopEnd]
                    : [source.from, source.from + source.long];

                expect(begins).toBeCloseTo(clip.from, 6);
                expect(ends).toBeCloseTo(clip.from + clip.long, 6);
                expect(Math.abs(source.playbackRate.value - 1)).toBeLessThan(DRIFT);
            }

            const over = room.context.played.filter(({ source }) => !source.loop);
            const last = Math.max(...over.map(({ source }) => source.ends));
            expect(last).toBeLessThan(room.context.currentTime + STAYS);
        }
    });

    test('she and the cats walk and jump on the ground that is seen', async () => {
        for (const { ground, id, name, step } of GROUNDS) {
            const room = await open_room();
            await visit(room, id, step);

            const packs = new Set(list_played(room, name).map(({ pack }) => pack));
            expect({ id, name, packs: [...packs] }).toEqual({ id, name, packs: [ground] });
        }
    });

    test('the seven lanterns play seven notes, one after another', async () => {
        const room = await open_room();
        await visit(room, 'pipeline', 0);

        const lights = list_played(room, 'light');
        const notes = Array.from({ length: 7 }, (_, index) => `light-${index + 1}`);
        expect(lights.map(({ name }) => name)).toEqual(notes);

        for (const { source } of lights) expect(source.playbackRate.value).toBe(1);
    });

    test('a lantern is heard on the side where it hangs', async () => {
        const room = await open_room();
        await visit(room, 'faults', 1);

        const now = at(list_moments('faults', 1, RATE), RATE * 6);
        const moment = find_scene('faults').read(now);
        const sides = moment.sprites
            .filter(is_lantern)
            .map((sprite) => find_side(moment, sprite, now))
            .toSorted((one, other) => one - other);

        const pans = list_played(room, 'light').map(({ way }) => at(way, 2).pan.value);
        expect(pans).toHaveLength(6);
        expect(sides).toHaveLength(6);

        for (const [index, pan] of pans.entries()) {
            expect(Math.sign(pan)).toBe(Math.sign(at(sides, index)));
            expect(Math.abs(pan)).toBeLessThanOrEqual(Math.abs(at(sides, index)) + 0.05);
        }
    });

    test('the same clip is never heard twice in a row', async () => {
        const room = await open_room();
        await visit(room, 'end-to-end', 0);

        for (const name of ['paw', 'step']) {
            const clips = list_played(room, name).map((played) => played.name);
            expect(new Set(clips).size).toBeGreaterThan(4);

            for (const [index, clip] of clips.slice(1).entries()) {
                expect(clip).not.toBe(at(clips, index));
            }
        }
    });

    test('the storm is over with its last step', async () => {
        const room = await open_room();
        await visit(room, 'faults', 0);

        const storm = [...list_played(room, 'rain'), ...list_played(room, 'wind')];
        expect(storm).toHaveLength(2);
        expect(storm.every(({ source }) => source.stops === Infinity)).toBe(true);

        await visit(room, 'faults', 1);
        expect(storm.every(({ source }) => source.stops < room.context.currentTime)).toBe(true);
    });

    test('a visit to every step leaves nothing behind', async () => {
        const room = await open_room();

        for (const { id, steps } of PAGES) {
            for (const [step] of steps.entries()) {
                await visit(room, id, step, RATE_TOUR);

                const playing = room.context.list_playing();
                const loops = playing.filter(({ loop }) => loop);
                expect(playing.length).toBeLessThan(VOICES_MOST);
                expect(loops.length).toBeLessThan(LOOPS_MOST);
            }

            const air = list_played(room, 'air').filter(({ source }) => (
                source.stops > room.context.currentTime
            ));

            expect(air.map(({ pack }) => pack)).toEqual([find_place(id)]);
        }
    });
});

describe('a rest', () => {
    test('fades the sound out, then stops it, and the place comes back', async () => {
        const room = await open_room();
        await visit(room, 'faults', 0);
        vi.useFakeTimers();

        const { context, sound } = room;
        const begins = context.currentTime;
        const { way } = at(list_played(room, 'rain'), 0);
        const rested = sound.rest();
        expect(read_loud(way, begins + 0.01)).toBeGreaterThan(read_loud(way, begins) / 2);
        expect(read_loud(way, begins + 1)).toBeLessThan(read_loud(way, begins) / 100);

        context.advance(1.2);
        vi.advanceTimersByTime(1200);
        await rested;
        expect(context.state).toBe('suspended');
        expect(context.list_playing()).toHaveLength(0);

        await sound.wake();
        await visit(room, 'faults', 0);
        expect(context.state).toBe('running');
        expect(list_played(room, 'air')).toHaveLength(2);
        expect(list_played(room, 'rain')).toHaveLength(2);
    });

    test('is over at once when somebody comes back while it fades', async () => {
        const room = await open_room();
        await visit(room, 'unit', 0);
        vi.useFakeTimers();

        const { context, sound } = room;
        const rested = sound.rest();
        await sound.wake();
        context.advance(1.2);
        vi.advanceTimersByTime(1200);
        await rested;
        await settle();

        const { source, way } = at(list_played(room, 'air'), 0);
        expect(context.state).toBe('running');
        expect(source.stops).toBe(Infinity);
        expect(read_loud(way, context.currentTime + 2)).toBeGreaterThan(1);
    });

    test('nothing follows the picture while the sound rests', async () => {
        const { context, sound } = await open_room();
        await sound.prepare('unit');
        vi.useFakeTimers();

        const rested = sound.rest();
        vi.advanceTimersByTime(1200);
        await rested;

        const now = at(list_moments('unit', 0, RATE), 0);
        sound.follow({ id: 'unit', moment: find_scene('unit').read(now), now });
        sound.touch('tap');
        expect(context.played).toHaveLength(0);
        expect(sound.read_glow()).toBe(0);
    });

    test('the lantern in the header glows with the sound, and never too much', async () => {
        const { sound } = await open_room();
        expect(sound.read_glow()).toBeGreaterThan(0);
        expect(sound.read_glow()).toBeLessThanOrEqual(1);
    });
});
