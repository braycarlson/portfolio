import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import {
    add,
    at,
    distance,
    is_vector,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { INK_FIELDS } from '../engine/ink';
import { load_scene } from '../scenes';
import { LAMPS } from '../scenes/biodigital-jazz/sign';
import { read_swells, Tune, type Sounding } from '../scenes/biodigital-jazz/tune';
import { create_library } from './fakes';
import { list_points, load_skin, read_point } from './skin';
import { find_box } from './solid';
import { play_run } from './stage';
import bassist_address from '../band/bassist.bin?url';
import bassist_layout from '../band/bassist.json';
import drummer_address from '../band/drummer.bin?url';
import drummer_layout from '../band/drummer.json';
import pianist_address from '../band/pianist.bin?url';
import pianist_layout from '../band/pianist.json';
import saxophonist_address from '../band/saxophonist.bin?url';
import saxophonist_layout from '../band/saxophonist.json';
import stage_address from '../scenes/biodigital-jazz/cast.bin?url';
import stage_layout from '../scenes/biodigital-jazz/cast.json';
import trumpeter_address from '../band/trumpeter.bin?url';
import trumpeter_layout from '../band/trumpeter.json';
import type { Ink } from '../engine/ink';
import type { Picture } from '../engine/scene';

const BULB_LEVELS = 13;
const CELL = 1;
const CREAM = 0;
const FRAME = 1 / 30;
const LONG = 60_000;
const LOOKED = 0.2;
const NOTE_LONG = 1.5;
const PLAYS_FROM = 6;
const SIGN_LOW = 18;
const STRANDS = 3;
const TONES = 8;
const TOUCH = 0.2;

const SEATS = Object.freeze([
    { aspect: 0.46, lean: [-1, -1] },
    { aspect: 0.46, lean: [1, 1] },
    { aspect: 1.778, lean: [-1, -1] },
    { aspect: 1.778, lean: [-1, 1] },
    { aspect: 1.778, lean: [1, -1] },
    { aspect: 1.778, lean: [1, 1] },
] as const);

const SOUNDINGS: readonly Sounding[] = Object.freeze([
    { from: [23, 9, 6], grown: 1, loud: 0.8 },
    { from: [27, 15, 5], grown: 0.6, loud: 1 },
]);

interface Bit {
    readonly far: number;
    readonly half: number;
    readonly kind: number;
    readonly place: Vector;
    readonly strand: number;
}

const library = create_library();

const players = await Promise.all([
    load_skin(drummer_layout, drummer_address),
    load_skin(bassist_layout, bassist_address),
    load_skin(pianist_layout, pianist_address),
    load_skin(saxophonist_layout, saxophonist_address),
    load_skin(trumpeter_layout, trumpeter_address),
]);

const stage = await load_skin(stage_layout, stage_address);

const letters = find_box(list_points(stage, (bone) => bone === 'world')
    .map((point): Vector => [
        stage.places[point * 3] ?? 0,
        stage.places[point * 3 + 1] ?? 0,
        stage.places[point * 3 + 2] ?? 0,
    ])
    .filter(([, high]) => high > SIGN_LOW));

function find_touch({ casts }: Picture, bits: readonly Bit[]): number {
    assert(casts.length > players.length, 'the picture does not have more casts than players');
    assert(bits.length > 0, 'the list of ink points is empty');

    const cells = new Map<string, Vector[]>();

    for (const { place } of bits) {
        for (const cell of list_cells(place)) cells.set(cell, [...cells.get(cell) ?? [], place]);
    }

    let least = CELL;

    for (const [index, skin] of players.entries()) {
        const cast = at(casts, index + 1);

        for (const point of list_points(skin, () => true)) {
            const place = read_point(cast, skin, point);

            for (const other of cells.get(read_cell(place)) ?? []) {
                least = Math.min(least, distance(other, place));
            }
        }
    }

    return least;
}

function list_bits({ painted, size }: Ink): readonly Bit[] {
    assert(painted.length > 0, 'the ink has no painted points');
    assert(size.points > 2, 'the line has fewer than 3 points');

    return Array.from({ length: painted.length / INK_FIELDS }, (_, index): Bit => {
        const first = index * INK_FIELDS;

        return {
            far: at(painted, first + 3),
            half: at(painted, first + 11) / 2,
            kind: at(painted, first + 13),
            place: [at(painted, first), at(painted, first + 1), at(painted, first + 2)],
            strand: Math.floor(index / size.points) % STRANDS,
        };
    });
}

function list_cells(place: Vector): readonly string[] {
    assert(is_vector(place), 'the position is not a valid vector');

    const sides = [-CELL, 0, CELL];

    return sides.flatMap((x) => sides.flatMap((y) => sides.map((z) => (
        read_cell(add(place, [x, y, z]))
    ))));
}

function read_cell(place: Vector): string {
    assert(is_vector(place), 'the position is not a valid vector');

    return place.map((along) => Math.floor(along / CELL)).join(' ');
}

function read_places({ ink }: Tune, stroke: number): readonly Vector[] {
    assert(stroke >= 0, 'the stroke index is negative');
    assert(ink.painted.length > 0, 'the ink has no painted points');

    const { points } = ink.size;

    return Array.from({ length: points }, (_, point): Vector => {
        const first = (stroke * points + point) * INK_FIELDS;

        return [at(ink.painted, first), at(ink.painted, first + 1), at(ink.painted, first + 2)];
    });
}

function read_shade(eye: Vector, place: Vector, wall: number): Vector {
    assert(is_vector(eye, place), 'the eye or the position is not a valid vector');
    assert(eye[2] > wall, 'the eye is not in front of the wall');

    return add(eye, scale(subtract(place, eye), (eye[2] - wall) / (eye[2] - place[2])));
}

afterAll(() => { mock.restore(); });

describe('the melody', () => {
    test.each([0.4, 9, 60, 110])('swells around the notes on the first %d units', (end) => {
        const random = create_random(end * 10);
        const spots = Array.from({ length: 14 }, () => random() * 110);
        const swells = read_swells(spots, end);

        for (const [point, swell] of swells.entries()) {
            const far = end * point / (swells.length - 1);

            const heard = spots.reduce((sum, spot) => (
                sum + Math.exp(-(((far - spot) / NOTE_LONG) ** 2))
            ), 0);

            expect(Math.abs(swell - Math.min(1, heard))).toBeLessThan(1e-5);
        }
    });

    test('each horn has a center line between two lines at equal distances', () => {
        const tune = new Tune(create_library());
        tune.flow(12.3, 1, SOUNDINGS);

        for (const [voice, { from }] of SOUNDINGS.entries()) {
            const [below, middle, above] = [0, 1, 2].map((strand) => (
                read_places(tune, voice * STRANDS + strand)
            )) as unknown as readonly [readonly Vector[], readonly Vector[], readonly Vector[]];

            expect(distance(at(middle, 0), from)).toBeLessThan(1e-5);

            for (const [point, [x, y, z]] of middle.entries()) {
                const [low, high] = [at(below, point), at(above, point)];

                expect(low[0]).toBe(x);
                expect(high[0]).toBe(x);
                expect((low[1] + high[1]) / 2).toBeCloseTo(y, 4);
                expect(low[2]).toBeCloseTo(z + 0.05, 5);

                if (point > 30) expect(high[1] - low[1]).toBeWithin(0.83, 1.53);
            }
        }
    });

    test('has no ink before a horn is heard', () => {
        const tune = new Tune(create_library());
        tune.flow(12.3, 1, SOUNDINGS.map((sounding) => ({ ...sounding, grown: 0 })));

        expect(tune.ink.painted).toHaveLength(0);
        expect(tune.read_near([10, 25, -12])).toBeNull();
    });
});

describe('the melody on the stage', () => {
    test.each(SEATS)('is drawn behind the letters, seen from %p', async ({ aspect, lean }) => {
        const scene = await load_scene('biodigital-jazz', library);
        const crossed = new Set<string>();
        let hidden = 0;

        for (let frame = 1; frame <= 240; frame += 1) {
            const since = frame * FRAME;
            const now = { aspect, lean, since, spent: FRAME, started: since + 9, step: 1 };
            const { inks, shot } = scene.play(now);

            if (at(inks, 1).painted.length === 0) continue;

            for (const { half, place } of list_bits(at(inks, 1))) {
                const [x, y] = read_shade(shot.eye, place, letters.high[2]);
                const beside = Math.max(letters.low[0] - x, x - letters.high[0]);
                const over = Math.max(letters.low[1] - y, y - letters.high[1]);

                if (Math.max(beside, over) > half) continue;

                hidden += 1;

                if (place[2] > letters.low[2]) crossed.add(place.map(Math.round).join(' '));
            }
        }

        expect([...crossed]).toEqual([]);
        expect(hidden).toBeGreaterThan(50_000);
    }, LONG);

    test('does not touch a player, a horn or a cymbal', async () => {
        const scene = await load_scene('biodigital-jazz', library);
        const gaps: number[] = [];
        let looked = PLAYS_FROM;

        play_run(scene, { frame: FRAME, seconds: 15, started: 9, step: 1 }, (picture, since) => {
            if (since < looked) return;

            looked += LOOKED;
            gaps.push(find_touch(picture, list_bits(at(picture.inks, 1)).filter(({ far }) => (
                far > 3
            ))));
        });

        expect(gaps.length).toBeGreaterThan(30);
        expect(Math.min(...gaps)).toBeGreaterThan(TOUCH);
    }, LONG);

    test('bulbs at a note are bright and colored bulbs match a nearby line', async () => {
        const scene = await load_scene('biodigital-jazz', library);
        let colored = 0;
        let lit = 0;

        play_run(scene, { frame: FRAME, seconds: 16, started: 9, step: 1 }, ({ inks }, since) => {
            if (since < PLAYS_FROM) return;

            const [bulbs, tune] = [at(inks, 0), at(inks, 1)];
            const bits = list_bits(tune).filter(({ strand }) => strand === 1);
            const notes = bits.filter(({ far, half }) => (far > 14) && half > 0.46);

            for (const [index, { place: [x, y] }] of LAMPS.entries()) {
                const kind = at(bulbs.lines, index * bulbs.size.points * INK_FIELDS + 13);
                const level = Math.floor(kind / TONES) / BULB_LEVELS;
                const tone = kind % TONES;

                if (notes.some(({ place }) => Math.hypot(place[0] - x, place[1] - y) < 1)) {
                    lit += 1;

                    expect(level).toBeGreaterThan(0.75);
                }

                if (tone === CREAM) continue;

                colored += 1;

                expect(bits.some(({ kind: painted, place }) => (
                    painted % TONES === tone && Math.hypot(place[0] - x, place[1] - y) < 6
                ))).toBe(true);
            }
        });

        expect(lit).toBeGreaterThan(1000);
        expect(colored).toBeGreaterThan(1000);
    }, LONG);

    test('is half as bright behind the letters as at the horns', () => {
        const tune = new Tune(library);
        const lights = new Map<string, number>();

        spyOn(tune.ink, 'level').mockImplementation((group, { light = 0 }) => {
            lights.set(group, light);
        });

        tune.flow(12.3, 0.8, SOUNDINGS.map((sounding) => ({ ...sounding, grown: 1 })));

        const bits = list_bits(tune.ink).map(({ far, kind, place }) => ({
            far,
            light: lights.get(`tune_${Math.floor(kind / TONES)}`) ?? 0,
            place,
        }));

        for (const [index, { far, light, place }] of bits.entries()) {
            const before = far > 0 ? at(bits, index - 1).light : 0.8;

            expect(Math.abs(light - before)).toBeLessThan(0.05);

            if (place[2] < letters.low[2] - 1.5) expect(light).toBeCloseTo(0.4, 6);
        }
    });
});
