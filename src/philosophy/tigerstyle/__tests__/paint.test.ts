import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, VECTOR_ZERO, type Pair } from '@/philosophy/engine/vector';
import { spin } from '../engine/basis';
import { Ink } from '../engine/ink';
import { count_columns, create_corners, create_tables, type Level } from '../engine/paint';
import { link_programs } from '../engine/programs';
import { create_band } from '../engine/ribbon';
import { count_covers } from './cover';
import { create_library } from './fakes';
import { FakeGraphics } from './graphics';
import type { Uniforms } from '../engine/gpu';
import address from '../scenes/zero-copy/pair.bin?url';
import layout from '../scenes/zero-copy/pair.json';

const APART = 10;
const COLUMNS = 6;
const FIELDS = 16;
const SINK_MOST = 0.004;
const SPOTS = 1500;
const TURN_MOST = 0.2;

const DRAWN = Object.freeze([
    'place_x place_y place_z along',
    'facing_x facing_y facing_z long',
    'way_x way_y way_z wide',
    'radius kind seed order',
]);

const LEVELS = Object.freeze([
    'light',
    'grown',
    'gone',
    'slide',
    'swing',
    'wide',
    'cover',
    'even',
] as const);

const STORED = Object.freeze([
    'place_x place_y place_z',
    'facing_x facing_y facing_z',
    'way_x way_y way_z',
    'along long wide radius',
    'kind seed order',
]);

interface Strokes {
    readonly columns: Uint8Array;
    readonly kept: Uint8Array;
    readonly strips: Uint32Array;
}

function create_strokes(seed: number, share: number): Strokes {
    assert(Number.isInteger(seed), 'the seed is not a whole number');
    assert(share <= 1, 'no more than every point is kept');

    const random = create_random(seed);
    const counts = Array.from({ length: 12 }, () => 2 + Math.floor(random() * 20));
    const strips = new Uint32Array(counts.length * 2);
    const kept: number[] = [];

    for (const [strip, count] of counts.entries()) {
        strips.set([kept.length, count], strip * 2);

        for (let point = 0; point < count; point += 1) {
            const inner = point % (count - 1) > 0;
            kept.push(inner && random() > share ? 0 : 1);
        }
    }

    const columns = Uint8Array.from(counts, () => at([1, 2, 3, 6], Math.floor(random() * 4)));

    return { columns, kept: Uint8Array.from(kept), strips };
}

function create_values(): Uniforms {
    return {
        u_eye: [0, 0, 60],
        u_flame: [0, 0, 0, 0],
        u_flip: 1,
        u_tones: Array.from({ length: 24 }, (_, index) => index / 24),
        u_view: Array.from({ length: 16 }, (_, index) => Number(index % 5 === 0)),
    };
}

function list_ordered(values: Iterable<number>): readonly number[] {
    assert(values !== null, 'there is nothing to order');

    return [...values].sort((left, right) => left - right);
}

function name_values(values: ArrayLike<number>, rows: readonly string[]): object {
    assert(rows.length > 0, 'the numbers have no names');
    assert(values.length === FIELDS, 'a point has sixteen numbers');

    const names = rows.join(' ').split(' ');
    assert(names.length === FIELDS, 'a point has sixteen names');

    return Object.fromEntries(names.map((name, index) => [name, at(values, index)]));
}

afterAll(() => { mock.restore(); });

describe('a round stroke', () => {
    test('is cut into as few flat columns as keep it round', () => {
        const random = create_random(301);
        const used = new Set<number>();

        for (let index = 0; index < SPOTS; index += 1) {
            const [wide, radius] = [mix(0.01, 1.6, random()), mix(0.2, 40, random() ** 3)];
            const count = count_columns(wide, radius);

            const [now, fewer] = [count, at([1, 1, 2, 3, 3, 3], count - 1)].map((columns) => {
                const half = wide / radius / columns / 2;

                return Math.max(radius * (1 - Math.cos(half)) / SINK_MOST, half / TURN_MOST);
            }) as [number, number];

            used.add(count);

            if (count < COLUMNS) expect(now).toBeLessThanOrEqual(1);
            if (count > 1) expect(fewer).toBeGreaterThan(0.99);
        }

        expect(list_ordered(used)).toEqual([1, 2, 3, COLUMNS]);
    });
});

describe('the triangles', () => {
    test.each([1, 0.4])('of all strokes cover each once when %d of the points stay', (share) => {
        const { columns, kept, strips } = create_strokes(302, share);
        const corners = create_corners(strips, columns, kept);
        const random = create_random(303);
        const homes = new Map<number, Pair>();
        const longs: number[] = [];

        for (let strip = 0; strip < columns.length; strip += 1) {
            const [first, count] = [at(strips, strip * 2), at(strips, strip * 2 + 1)];
            let row = 0;

            for (let point = first; point < first + count; point += 1) {
                if (kept[point] === 0) continue;

                homes.set(point, [strip * APART, row]);
                row += 1;
            }

            longs.push(row - 1);
        }

        function lay(corner: number): Pair {
            assert(corner >= 0, 'the corners are counted from zero');

            const home = homes.get(Math.floor(corner / (COLUMNS + 1)));
            assert(home !== undefined, 'a triangle hangs on a point that was dropped');

            return [home[0] + corner % (COLUMNS + 1), home[1]];
        }

        for (let index = 0; index < SPOTS; index += 1) {
            const spot: Pair = [random() * columns.length * APART, random() * 24];
            const [across, strip] = [spot[0] % APART, Math.floor(spot[0] / APART)];
            const covered = Math.max(across / COLUMNS, spot[1] / at(longs, strip)) < 1;

            expect(count_covers(corners, lay, spot)).toBe(covered ? 1 : 0);
        }
    });

    test.each([200, 400])('of smoke with %i rows cover the whole band once', (count) => {
        const corners = create_band(count);
        const random = create_random(304);
        const [columns, rows] = [8, count - 3];

        for (let index = 0; index < SPOTS / 10; index += 1) {
            const spot: Pair = [random() * columns, random() * rows];

            const covers = count_covers(corners, (corner) => (
                [corner % (columns + 1), Math.floor(corner / (columns + 1))]
            ), spot);

            expect(covers).toBe(1);
        }

        expect(corners).toHaveLength(columns * rows * 6);
    });
});

test('the tables hold every number of every point where the shader looks for it', () => {
    const { kept, strips } = create_strokes(305, 0.5);
    const random = create_random(306);
    const count = kept.length;
    const lines = Float32Array.from({ length: count * FIELDS }, () => random() + 0.1);
    const bones = Uint8Array.from({ length: count * 4 }, () => random() * 90);
    const weights = Float32Array.from({ length: count * 4 }, () => random());
    const tables = create_tables({ bones, far: kept, lines, strips, weights });

    for (let point = 0; point < count; point += 1) {
        const [first, last] = [point * FIELDS, (point + 1) * FIELDS];
        const drawn = name_values(tables.lines.subarray(first, last), DRAWN);
        const stored = name_values(lines.subarray(first, last), STORED);
        const skin = Array.from(tables.skins.subarray(point * 8, point * 8 + 8));

        expect(drawn).toEqual(stored);
        expect(skin.slice(0, 4)).toEqual(Array.from(bones.subarray(point * 4, point * 4 + 4)));
        expect(skin.slice(4)).toEqual(Array.from(weights.subarray(point * 4, point * 4 + 4)));
    }

    const [near, far] = [tables.corners, tables.corners_far].map((corners) => (
        list_ordered(new Set(Array.from(corners, (corner) => Math.floor(corner / (COLUMNS + 1)))))
    ));

    const stay = Array.from(kept, (stays, point) => (stays > 0 ? [point] : [])).flat();

    expect(near).toHaveLength(count);
    expect(far).toEqual(stay);
});

describe('what lies on the graphics card', () => {
    test.each([
        [1, 5],
        [2, 3],
    ])('is the ink that was laid last, in %d columns, from afar by %d points', async (...size) => {
        const [columns, points_far] = size;
        const graphics = new FakeGraphics();
        const gpu = graphics.open();
        const { paint } = await link_programs(gpu);
        const ink = new Ink(gpu, { columns, points: 5, points_far, strokes: 7 }, ['one', 'two']);
        const grain = gpu.create_table({ height: 1, width: 1 });
        const random = create_random(307);
        const levels = [new Map([['wide', 1]]), new Map([['wide', 1]])];
        let laid = 0;
        gpu.draw_into(null);

        for (let turn = 0; turn < 400; turn += 1) {
            const group = Math.floor(random() * 2);
            const wipes = random() < 0.2 || laid === 7;

            if (wipes) ink.clear();

            laid = wipes ? 0 : laid;

            if (random() < 0.5) {
                const [from, to] = [random() * 9, random() * 9];
                const facing = [0, 0, 1] as const;
                const stroke = { facing, group, seed: turn, tone: 3, width: 0.2 };
                ink.lay(stroke, (share) => [mix(from, to, share), share, from]);
                laid += 1;
            }

            if (random() < 0.3) {
                const field = at(LEVELS, Math.floor(random() * LEVELS.length));
                const value = Math.fround(random());
                ink.level(at(['one', 'two'], group), { [field]: value } as Partial<Level>);
                at(levels, group).set(field, value);
            }

            const before = graphics.count;
            const points = turn % 2 === 0 ? points_far : 5;
            ink.send();
            ink.draw_paint(paint, { ...create_values(), u_grain: grain }, turn % 2 === 0);

            expect(graphics.count - before).toBe(Math.min(1, laid));

            if (laid === 0) continue;

            const values = graphics.read();
            const table = graphics.read_table(values.get('u_lines') as object);
            const groups = graphics.read_table(values.get('u_groups') as object);

            const drawn = new Set(graphics.read_corners().map((corner) => (
                Math.floor(corner / (COLUMNS + 1))
            )));

            const wanted = Array.from({ length: laid * points }, (_, point) => (
                Math.floor(point / points) * 5 + point % points * (4 / (points - 1))
            ));

            expect(graphics.corners_drawn).toBe(laid * (points - 1) * columns * 6);
            expect(list_ordered(drawn)).toEqual(wanted);
            expect(table.subarray(0, ink.painted.length)).toEqual(ink.painted);

            for (const [index, level] of levels.entries()) {
                for (const [name, value] of level) {
                    const place = LEVELS.indexOf(name as keyof Level);
                    const row = place < 4 ? 0 : 256;

                    expect(groups[row + index * 4 + place % 4]).toBe(value);
                }
            }
        }
    });

    test('is the pose that a cast shows, moved or not, near by or far away', async () => {
        const graphics = new FakeGraphics();
        const gpu = graphics.open();
        const { body } = await link_programs(gpu);
        const cast = await create_library(gpu).load(layout, address);
        const random = create_random(308);
        const values = { ...create_values(), u_light: [0, 0, 0, 1], u_shrink: 0 };
        gpu.draw_into(null);

        for (let turn = 0; turn < 60; turn += 1) {
            if (random() < 0.6) {
                const bone = at(cast.layout.bones, Math.floor(random() * cast.layout.bones.length));
                cast.move(bone, spin([random(), 1, random()], random() * 90), VECTOR_ZERO);
            }

            cast.settle(1);
            cast.send();
            cast.draw_body(body, values, turn % 2 === 0);
            const table = graphics.read_table(graphics.read().get('u_bones') as object);
            const { rows, width } = layout.arrays[turn % 2 === 0 ? 'index_far' : 'index'];

            expect(table).toEqual(cast.poses);
            expect(graphics.corners_drawn).toBe(rows * width);
        }
    });
});
