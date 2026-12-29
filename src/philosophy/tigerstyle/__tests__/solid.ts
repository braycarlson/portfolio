import { assert } from '@/assert';
import { add, at, distance, dot, is_vector, scale, type Vector } from '@/philosophy/engine/vector';
import { read_point, type Skin } from './skin';
import type { Cast } from '../engine/cast';

const APART = 0.2;
const CUTS_MOST = 40;
const FAR = 1e6;
const HALF = 512;
const ROW = 1024;
const SIDES = 96;

const WAYS: readonly Vector[] = Object.freeze(Array.from({ length: SIDES }, (_, side): Vector => {
    const high = 1 - 2 * (side + 0.5) / SIDES;
    const wide = Math.sqrt(1 - high ** 2);
    const around = side * Math.PI * (3 - Math.sqrt(5));

    return [Math.cos(around) * wide, high, Math.sin(around) * wide];
}));

export interface Box {
    readonly high: Vector;
    readonly low: Vector;
}

export interface Solid {
    readonly corners: readonly number[];
    readonly places: readonly Vector[];
}

export type Keep = (lead: string, place: Vector) => boolean;

export function find_box(places: readonly Vector[]): Box {
    assert(places.length > 0, 'the list of positions is empty');

    let [low, high]: [Vector, Vector] = [[FAR, FAR, FAR], [-FAR, -FAR, -FAR]];

    for (const [x, y, z] of places) {
        low = [Math.min(low[0], x), Math.min(low[1], y), Math.min(low[2], z)];
        high = [Math.max(high[0], x), Math.max(high[1], y), Math.max(high[2], z)];
    }

    assert(low[0] <= high[0], 'the low x of the box is greater than its high x');

    return { high, low };
}

export function find_room(one: Solid, other: Solid, most: number): number {
    assert(one.corners.length > 0, 'the first solid has no corners');
    assert(other.corners.length > 0, 'the second solid has no corners');
    assert(most > 0, 'the maximum distance is not positive');

    const both = [one, other].map(({ corners, places }) => (
        find_box(corners.map((corner) => at(places, corner)))
    ));
    const box = meet(at(both, 0), at(both, 1), most);

    if (box.low.some((low, axis) => low > at(box.high, axis))) return most;

    const cells = new Map<number, Vector[]>();
    const reached = new Set<number>();

    for (const place of list_surface(one, box)) {
        const cell = read_cell(place, most);
        const known = cells.get(cell);

        if (known === undefined) {
            cells.set(cell, [place]);
            for (const near of list_cells(place, most)) reached.add(near);
        } else {
            known.push(place);
        }
    }

    let least = most;

    for (const place of list_surface(other, box)) {
        if (!reached.has(read_cell(place, most))) continue;

        for (const cell of list_cells(place, most)) {
            const near = cells.get(cell) ?? [];
            for (const known of near) least = Math.min(least, distance(known, place));
        }
    }

    return least;
}

export function find_sunk(one: Solid, other: Solid): number {
    assert(one.corners.length > 0, 'the first solid has no corners');
    assert(other.corners.length > 0, 'the second solid has no corners');

    const places = [...new Set(one.corners)].map((corner) => at(one.places, corner));
    const walls = WAYS.map((way) => Math.max(...places.map((place) => dot(way, place))));
    let deepest = -FAR;

    for (const place of list_surface(other, find_box(places))) {
        const deep = WAYS.reduce((least, way, side) => (
            Math.min(least, at(walls, side) - dot(way, place))
        ), FAR);
        deepest = Math.max(deepest, deep);
    }

    assert(deepest < FAR, 'the depth is out of range');

    return deepest;
}

export function pick_solid(skin: Skin, places: readonly Vector[], keep: Keep): Solid {
    assert(skin.count === places.length, 'the numbers of points and positions differ');
    assert(typeof keep === 'function', 'the filter callback is not a function');

    const kept = places.map((place, index) => keep(at(skin.leads, index), place));
    const corners: number[] = [];

    for (let first = 0; first < skin.corners.length; first += 3) {
        const triangle = [0, 1, 2].map((corner) => at(skin.corners, first + corner));

        if (triangle.every((corner) => at(kept, corner))) corners.push(...triangle);
    }

    assert(corners.length > 0, 'no triangles of the skin match the filter');

    return { corners, places };
}

export function read_places(cast: Cast, skin: Skin): readonly Vector[] {
    assert(cast.poses.length > 0, 'the list of poses is empty');
    assert(skin.count > 0, 'the skin has no points');

    return Array.from({ length: skin.count }, (_, index) => read_point(cast, skin, index));
}

function list_cells([x, y, z]: Vector, size: number): readonly number[] {
    assert(is_vector([x, y, z]), 'the position is not a valid vector');
    assert(size > 0, 'the cell size is not positive');

    const steps = [-size, 0, size];

    return steps.flatMap((across) => steps.flatMap((high) => steps.map((deep) => (
        read_cell([x + across, y + high, z + deep], size)
    ))));
}

function* list_surface({ corners, places }: Solid, { high, low }: Box): Generator<Vector> {
    assert(corners.length % 3 === 0, 'the number of corners is not a multiple of 3');
    assert(places.length > 0, 'the list of positions is empty');
    assert(is_vector(high, low), 'the corners of the box are not valid vectors');

    for (let first = 0; first < corners.length; first += 3) {
        const [one, two, three] = [0, 1, 2].map((corner) => (
            at(places, at(corners, first + corner))
        )) as [Vector, Vector, Vector];
        const missed = [0, 1, 2].some((axis) => (
            Math.max(at(one, axis), at(two, axis), at(three, axis)) < at(low, axis)
            || Math.min(at(one, axis), at(two, axis), at(three, axis)) > at(high, axis)
        ));

        if (missed) continue;

        const long = Math.max(distance(one, two), distance(one, three), distance(two, three));
        const cuts = Math.min(CUTS_MOST, Math.max(1, Math.ceil(long / APART)));

        for (let row = 0; row <= cuts; row += 1) {
            for (let column = 0; column <= cuts - row; column += 1) {
                yield add(
                    scale(one, row / cuts),
                    add(scale(two, column / cuts), scale(three, (cuts - row - column) / cuts)),
                );
            }
        }
    }
}

function meet(one: Box, other: Box, most: number): Box {
    assert(is_vector(one.low, one.high), 'the corners of the first box are not valid vectors');
    assert(is_vector(other.low, other.high), 'the corners of the second box are not valid vectors');
    assert(most > 0, 'the maximum distance is not positive');

    return {
        high: [
            Math.min(one.high[0], other.high[0]) + most,
            Math.min(one.high[1], other.high[1]) + most,
            Math.min(one.high[2], other.high[2]) + most,
        ],
        low: [
            Math.max(one.low[0], other.low[0]) - most,
            Math.max(one.low[1], other.low[1]) - most,
            Math.max(one.low[2], other.low[2]) - most,
        ],
    };
}

function read_cell([x, y, z]: Vector, size: number): number {
    assert(is_vector([x, y, z]), 'the position is not a valid vector');
    assert(size > 0, 'the cell size is not positive');

    const [column, row, layer] = [x, y, z].map((value) => Math.floor(value / size) + HALF);
    const cell = ((column ?? 0) * ROW + (row ?? 0)) * ROW + (layer ?? 0);
    assert(cell >= 0, 'the cell index is negative');

    return cell;
}
