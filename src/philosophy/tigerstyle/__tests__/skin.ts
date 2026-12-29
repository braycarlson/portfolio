import { assert } from '@/assert';
import { at, cross, length, normalize, type Vector } from '@/philosophy/engine/vector';
import { Pack } from '../engine/pack';
import type { Cast, CastLayout } from '../engine/cast';

const CELL = 0.25;
const FIELDS = 12;
const HOLDS = 4;
const ROOM = 65_536;

export interface Skin {
    readonly bones: ArrayLike<number>;
    readonly corners: ArrayLike<number>;
    readonly count: number;
    readonly leads: readonly string[];
    readonly places: ArrayLike<number>;
    readonly weights: ArrayLike<number>;
}

export function find_depth(top: readonly Vector[], under: readonly Vector[], up: Vector): number {
    assert(top.length > 0, 'the list of top positions is empty');
    assert(under.length > 0, 'the list of lower positions is empty');
    assert(length(up) > 0, 'the length of the up vector is not positive');

    const across = normalize(cross(up, Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const along = cross(up, across);
    const heights = new Map<number, number>();
    let deepest = -Infinity;

    for (const [column, row, high] of project(under, [across, along, up])) {
        const cell = Math.floor(column / CELL) * ROOM + Math.floor(row / CELL);
        heights.set(cell, Math.max(heights.get(cell) ?? -Infinity, high));
    }

    for (const [column, row, high] of project(top, [across, along, up])) {
        const cell = Math.floor(column / CELL) * ROOM + Math.floor(row / CELL);
        deepest = Math.max(deepest, (heights.get(cell) ?? -Infinity) - high);
    }

    assert(!Number.isNaN(deepest), 'the depth is not a number');

    return deepest;
}

export function find_nearest(ones: readonly Vector[], others: readonly Vector[]): number {
    assert(ones.length > 0, 'the first list of positions is empty');
    assert(others.length > 0, 'the second list of positions is empty');

    let least = Infinity;

    for (const [x, y, z] of ones) {
        for (const other of others) {
            const [a, b, c] = [other[0] - x, other[1] - y, other[2] - z];
            const square = a * a + b * b + c * c;

            if (square < least) least = square;
        }
    }

    return Math.sqrt(least);
}

export async function load_skin(layout: CastLayout, address: string): Promise<Skin> {
    assert(layout.bones.length > 0, 'the list of bones is empty');
    assert(address.length > 0, 'the file address is empty');

    const pack = await Pack.load(address, layout.arrays);
    const [bones, places, weights] = [pack.read('bone'), pack.read('place'), pack.read('weight')];
    const corners = pack.read('index');
    const count = places.length / 3;
    assert(weights.length === count * HOLDS, 'the number of weights is not 4 per point');

    const leads = Array.from({ length: count }, (_, index) => {
        const first = index * HOLDS;
        const holds = Array.from({ length: HOLDS }, (_, hold) => weights[first + hold] ?? 0);
        const lead = holds.indexOf(Math.max(...holds));

        return at(layout.bones, bones[first + lead] ?? 0);
    });

    return { bones, corners, count, leads, places, weights };
}

export function list_points(skin: Skin, keep: (bone: string) => boolean): readonly number[] {
    assert(skin.count > 0, 'the skin has no points');
    assert(typeof keep === 'function', 'the filter callback is not a function');

    const points = skin.leads.flatMap((lead, index) => keep(lead) ? [index] : []);
    assert(points.length > 0, 'no points of the skin match the filter');

    return points;
}

function project(places: readonly Vector[], axes: readonly Vector[]): readonly Vector[] {
    assert(places.length > 0, 'the list of positions is empty');
    assert(axes.length === 3, 'the list does not have 3 axes');

    const [across, along, up] = [at(axes, 0), at(axes, 1), at(axes, 2)];

    return places.map(([x, y, z]): Vector => [
        x * across[0] + y * across[1] + z * across[2],
        x * along[0] + y * along[1] + z * along[2],
        x * up[0] + y * up[1] + z * up[2],
    ]);
}

export function read_point({ poses }: Cast, skin: Skin, index: number): Vector {
    assert(poses.length > 0, 'the list of poses is empty');
    assert(index < skin.count, 'the point index is out of range');

    const { bones, places, weights } = skin;
    const place: [number, number, number] = [0, 0, 0];

    for (let hold = 0; hold < HOLDS; hold += 1) {
        const weight = weights[index * HOLDS + hold] ?? 0;
        const first = (bones[index * HOLDS + hold] ?? 0) * FIELDS;

        for (const row of [0, 1, 2] as const) {
            let sum = poses[first + row * 4 + 3] ?? 0;

            for (let axis = 0; axis < 3; axis += 1) {
                sum += (poses[first + row * 4 + axis] ?? 0) * (places[index * 3 + axis] ?? 0);
            }

            place[row] += weight * sum;
        }
    }

    return place;
}
