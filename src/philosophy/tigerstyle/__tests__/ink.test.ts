import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { mix, mix_vector } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import {
    at,
    distance,
    normalize,
    subtract,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { Ink, INK_FIELDS, type InkStroke } from '../engine/ink';
import { count_columns, FIELD_WIDTH } from '../engine/paint';
import { follow } from '../engine/path';
import { FAR_PIXEL } from '../engine/stage';
import { load_scene } from '../scenes';
import { create_spots } from './chance';
import { create_gpu, create_library } from './fakes';
import { play_run } from './stage';

const GROUPS = Object.freeze(['one', 'two']);
const LONG = 60_000;
const POINTS = 11;
const RADIUS = 40;
const SAG_PIXELS = 2;
const STROKES = 40;
const TAPER: Pair = Object.freeze([1, 0.2] as const);
const TONES = 8;

const SPOTS = create_spots(311, STROKES * 5, 4);
const WAYS = create_spots(312, STROKES + 1, 30);

interface Laid {
    readonly stroke: InkStroke;
    readonly swell: (share: number) => number;
    readonly walk: (share: number) => Vector;
}

function create_laid(index: number): Laid {
    assert(index >= 0, 'the strokes are counted from zero');

    const [width, facing, eye] = [index / 40 + 0.05, at(WAYS, index), at(WAYS, index + 1)];
    const plain = { group: index % 2, seed: index * 0.37, tone: index % TONES, width };
    const points = SPOTS.slice(index * 5, index * 5 + 5);

    const stroke = index % 3 > 0
        ? { ...plain, facing: normalize(facing), order: index }
        : { ...plain, eye, taper: TAPER };

    function swell(share: number): number {
        assert(share >= 0, 'a stroke starts at its first point');
        assert(share <= 1, 'a stroke ends at its last point');

        return 1 + share * index;
    }

    function walk(share: number): Vector {
        assert(share >= 0, 'a stroke starts at its first point');
        assert(share <= 1, 'a stroke ends at its last point');

        return follow(points, share);
    }

    return { stroke, swell, walk };
}

function find_sag(ink: Ink): number {
    assert(ink.lines.length > 0, 'the ink has no strokes');

    const { painted } = ink;
    const { points, points_far = points } = ink.size;
    const stride = (points - 1) / (points_far - 1);
    let sag = 0;

    for (let point = 0; point < painted.length / INK_FIELDS; point += 1) {
        const inner = point % points % stride;

        if (inner === 0) continue;

        const [from, to] = [point - inner, point - inner + stride].map((end) => (
            read_place(painted, end)
        )) as [Vector, Vector];

        const straight = mix_vector(from, to, inner / stride);
        sag = Math.max(sag, distance(straight, read_place(painted, point)));
    }

    return sag;
}

function find_widest({ painted }: Ink): number {
    assert(painted.length % INK_FIELDS === 0, 'a point of the ink is missing values');

    let widest = 0;

    for (let first = 0; first < painted.length; first += INK_FIELDS) {
        widest = Math.max(widest, at(painted, first + FIELD_WIDTH));
    }

    return widest;
}

function measure(places: readonly Vector[], last: number): number {
    assert(last < places.length, 'the stroke is not that long');
    assert(places.length > 1, 'a stroke leads from one place to another');

    return places.slice(1, last + 1).reduce((sum, place, index) => (
        sum + distance(at(places, index), place)
    ), 0);
}

function read_place(painted: Float32Array, point: number): Vector {
    assert(painted.length > point * INK_FIELDS, 'the ink has no such point');
    assert(point >= 0, 'the points are counted from zero');

    const first = point * INK_FIELDS;

    return [at(painted, first), at(painted, first + 1), at(painted, first + 2)];
}

afterAll(() => { mock.restore(); });

describe('a stroke of live ink', () => {
    test('lies along its path, faces its way, and swells and tapers as it was told', () => {
        const ink = new Ink(create_gpu(), { points: POINTS, strokes: STROKES }, GROUPS);
        const strokes = Array.from({ length: STROKES }, (_, index) => create_laid(index));

        for (const { stroke, swell, walk } of strokes) ink.lay(stroke, walk, swell);

        for (const [index, { stroke, swell, walk }] of strokes.entries()) {
            const places = Array.from({ length: POINTS }, (_, point) => walk(point / (POINTS - 1)));
            const [from, to] = stroke.taper ?? [1, 1];

            for (const [point, place] of places.entries()) {
                const share = point / (POINTS - 1);
                const first = (index * POINTS + point) * INK_FIELDS;
                const last = Math.min(point + 1, POINTS - 1);
                const way = subtract(at(places, last), at(places, Math.max(0, point - 1)));
                const wide = stroke.width * swell(share) * mix(from, to, share);

                const facing = 'eye' in stroke
                    ? normalize(subtract(stroke.eye, place))
                    : stroke.facing;

                const wanted = [
                    ...place,
                    measure(places, point),
                    ...facing,
                    measure(places, POINTS - 1),
                    ...normalize(way),
                    wide,
                    RADIUS,
                    stroke.tone + stroke.group * TONES,
                    stroke.seed,
                    stroke.order ?? 0,
                ];

                const found = Array.from(ink.painted.subarray(first, first + INK_FIELDS));
                const off = found.map((value, field) => Math.abs(value - at(wanted, field)));

                expect(Math.max(...off)).toBeLessThan(1e-4);
            }
        }
    });

    test('is as long as it is painted, and gone when it is wiped', () => {
        const ink = new Ink(create_gpu(), { points: POINTS, strokes: STROKES }, GROUPS);
        const random = create_random(313);

        for (const count of [1, 7, STROKES]) {
            ink.clear();

            for (let index = 0; index < count; index += 1) {
                const { stroke, walk } = create_laid(Math.floor(random() * STROKES));
                ink.lay(stroke, walk);
            }

            expect(ink.painted).toHaveLength(count * POINTS * INK_FIELDS);
        }

        ink.clear();

        expect(ink.painted).toHaveLength(0);
    });
});

describe.each(PAGES.map(({ id, steps }) => [id, steps.length] as const))('%s', (id, steps) => {
    test('has no ink that shows its columns up close or its missing points from afar', async () => {
        const scene = await load_scene(id, create_library());
        const inks = new Set<Ink>();
        let started = 0;

        function look(ink: Ink): void {
            assert(ink.size.strokes > 0, 'there is no ink');

            inks.add(ink);

            expect(count_columns(find_widest(ink), RADIUS)).toBeLessThanOrEqual(
                ink.size.columns ?? 1,
            );

            expect(find_sag(ink)).toBeLessThan(FAR_PIXEL * SAG_PIXELS);
        }

        for (let step = 0; step < steps; step += 1) {
            started = play_run(scene, { frame: 0.1, seconds: 14, started, step }, ({ inks }) => {
                for (const ink of inks) look(ink as Ink);
            });
        }

        const coarse = [...inks].filter(({ size: { points, points_far = points } }) => (
            points_far < points
        ));

        expect(coarse).toHaveLength(id === 'simplicity-and-elegance' ? 4 : 0);
    }, LONG);
});
