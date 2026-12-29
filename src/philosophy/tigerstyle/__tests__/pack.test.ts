import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';
import { Pack, type PackedList, type PackedLists } from '../engine/pack';
import { FAR_PIXEL } from '../engine/stage';
import { measure_edge, Surface } from './surface';
import type { CastLayout } from '../engine/cast';

const COLUMNS = Object.freeze([1, 2, 3, 6]);
const HOME = join(import.meta.dir, '..');
const LINE_FIELDS = 16;
const LINE_KIND = 13;
const MODELS = Object.freeze([...new Bun.Glob('**/*.bin').scanSync(HOME)].sort());
const SPOTS = 60;
const TONES = 8;
const WEIGHT_SCALE = 4096;

interface Table {
    readonly list: PackedList;
    readonly values: readonly number[];
}

function create_table(seed: number, list: PackedList): Table {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(list.rows > 0, 'the table has no rows');

    const random = create_random(seed);
    const most = 2 ** (list.bytes * 8 - 2) - 1;

    const values = Array.from({ length: list.rows * list.width }, (_, index) => {
        const scale = at(list.scales, index % list.width % list.scales.length);

        return Math.round(mix(-most, most, random()) / 2) / scale;
    });

    return { list, values };
}

function pack({ list, values }: Table): Uint8Array {
    assert(values.length === list.rows * list.width, 'the number of values is incorrect');
    assert(list.bytes > 0, 'the number of bytes per value is not positive');

    const { bytes, rows, scales, width } = list;
    const packed = new Uint8Array(bytes * rows * width);

    for (const [index, value] of values.entries()) {
        const [row, column] = [Math.floor(index / width), index % width];
        const scale = at(scales, column % scales.length);
        const before = row > 0 ? at(values, index - width) : 0;
        const change = Math.round(value * scale) - Math.round(before * scale);
        const folded = change < 0 ? -2 * change - 1 : 2 * change;

        for (let plane = 0; plane < bytes; plane += 1) {
            const part = Math.floor(folded / 256 ** plane) % 256;
            packed[(plane * width + column) * rows + row] = part;
        }
    }

    return packed;
}

function sum_row(values: Float32Array, row: number, width: number): number {
    assert(row >= 0, 'the row index is negative');
    assert(width > 0, 'the width of a row is not positive');
    assert(values.length % width === 0, 'the number of values is not a multiple of the width');

    let sum = 0;

    for (let column = 0; column < width; column += 1) sum += at(values, row * width + column);

    assert(Number.isFinite(sum), 'the sum of the row is not finite');

    return sum;
}

describe('Pack', () => {
    test('read returns the original values of each packed table', () => {
        const tables = {
            corners: create_table(61, { bytes: 1, rows: 57, scales: [1], width: 4 }),
            lines: create_table(62, { bytes: 3, rows: 91, scales: [2048, 512, 7], width: 5 }),
            places: create_table(63, { bytes: 2, rows: 200, scales: [1024], width: 3 }),
        };
        const lists: PackedLists = Object.fromEntries(
            Object.entries(tables).map(([name, { list }]) => [name, list]),
        );
        const parts = Object.values(tables).map(pack);
        const bytes = new Uint8Array(parts.flatMap((part) => [...part]));
        const opened = new Pack(bytes, lists);

        for (const [name, { values }] of Object.entries(tables)) {
            expect(opened.read(name)).toEqual(Float32Array.from(values));
        }
    });
});

describe.each([...MODELS])('the model %s', (name) => {
    const address = join(HOME, name);

    async function open(): Promise<readonly [CastLayout, Pack]> {
        const layout: CastLayout = await Bun.file(address.replace('.bin', '.json')).json();
        const { body } = new Response(Bun.file(address));
        assert(body !== null, 'the body of the response is null');

        const opened = body.pipeThrough(new DecompressionStream('gzip'));
        const bytes = new Uint8Array(await new Response(opened).arrayBuffer());

        return [layout, new Pack(bytes, layout.arrays)];
    }

    test('the points have existing bones and weights with a sum of 1', async () => {
        const [{ bones }, model] = await open();

        for (const [hung, held] of [['bone', 'weight'], ['line_bone', 'line_weight']] as const) {
            const [joints, weights] = [model.read(hung), model.read(held)];
            const rows = Array.from({ length: weights.length / 4 }, (_, row) => row);
            const off = rows.map((row) => Math.abs(sum_row(weights, row, 4) - 1));

            expect(off.filter((sum) => sum > 4 / WEIGHT_SCALE)).toEqual([]);
            expect(joints.filter((joint) => joint >= bones.length)).toHaveLength(0);
            expect(weights.filter((weight) => weight < 0)).toHaveLength(0);
        }
    });

    test('the triangle indices refer to existing points', async () => {
        const [, model] = await open();
        const [corners, places] = [model.read('index'), model.read('place')];

        expect(corners.filter((corner) => corner >= places.length / 3)).toHaveLength(0);
        expect(corners.length % 3).toBe(0);
        expect(places.every(Number.isFinite)).toBe(true);
    });

    test('the strokes cover all points and use existing groups', async () => {
        const [{ groups }, model] = await open();
        const [lines, strips] = [model.read('line'), model.read('strip')];
        const used = new Set<number>();
        let points = 0;

        for (let strip = 0; strip < strips.length; strip += 2) {
            const [first, count] = [at(strips, strip), at(strips, strip + 1)];
            expect(first).toBe(points);
            points += count;

            for (let point = first; point < first + count; point += 1) {
                const kind = at(lines, point * LINE_FIELDS + LINE_KIND);
                expect(Number.isInteger(kind)).toBe(true);
                used.add(Math.floor(kind / TONES));
            }
        }

        expect(points).toBe(lines.length / LINE_FIELDS);
        expect(Math.max(...used)).toBeLessThan(groups.length);
    });

    test('the simplified body differs from the full body by less than a pixel', async () => {
        const [, model] = await open();
        const [near, far] = [model.read('index'), model.read('index_far')];
        const places = model.read('place');
        const random = create_random(64);

        expect(far.length).toBeLessThanOrEqual(near.length);

        if (near.length === 0) return;

        const [fine, light] = [new Surface(near, places), new Surface(far, places)];

        const off = Array.from({ length: SPOTS }, () => (
            Math.max(light.measure(fine.pick(random)), fine.measure(light.pick(random)))
        ));

        expect(Math.max(...off)).toBeLessThan(FAR_PIXEL);
    });

    test('the simplified strokes differ from the full strokes by less than a pixel', async () => {
        const [, model] = await open();
        const [lines, strips] = [model.read('line'), model.read('strip')];
        const kept = model.read('line_far');
        let off = 0;

        function read_place(point: number): Vector {
            assert(point >= 0, 'the point index is negative');

            const first = point * LINE_FIELDS;

            return [at(lines, first), at(lines, first + 1), at(lines, first + 2)];
        }

        for (let strip = 0; strip < strips.length; strip += 2) {
            const [first, count] = [at(strips, strip), at(strips, strip + 1)];
            const columns = [...kept.subarray(first, first + count)];
            const stays = columns.flatMap((column, row) => (column > 0 ? [first + row] : []));

            expect(COLUMNS).toContain(at(columns, 0));
            expect(new Set(columns.filter((column) => column > 0)).size).toBe(1);
            expect([at(stays, 0), at(stays, stays.length - 1)]).toEqual([first, first + count - 1]);

            for (const [index, from] of stays.slice(0, -1).entries()) {
                const to = at(stays, index + 1);

                for (let point = from + 1; point < to; point += 1) {
                    const spot = read_place(point);
                    off = Math.max(off, measure_edge(spot, read_place(from), read_place(to)));
                }
            }
        }

        expect(kept).toHaveLength(lines.length / LINE_FIELDS);
        expect(off).toBeLessThan(FAR_PIXEL);
    });
});
