import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { BOUND_TOTAL, bound_beam, bound_cube, describe_bounds, type Bound } from '../bounds';
import { create_random, type Random } from '../random';
import {
    add,
    cross,
    normalize,
    QUATERNION_STILL,
    scale,
    turn_about,
    turn_vector,
    type Vector,
} from '../vector';
import { is_within } from './within';
import type { UniformValue } from '../gpu';

const CASES = 300;
const SEED = 41;

function create_spot(random: Random): Vector {
    assert(typeof random === 'function', 'the random source is not a function');

    return [20 * random() - 10, 20 * random() - 10, 20 * random() - 10];
}

function row_of(value: UniformValue | undefined, row: number): readonly number[] {
    assert(value instanceof Float32Array, 'the uniform value is not a Float32Array');
    assert(row < BOUND_TOTAL, 'the row index is out of range');

    return Array.from(value.slice(4 * row, 4 * row + 4));
}

describe('bound_beam', () => {
    test('the bounding box contains all points inside the beam', () => {
        const random = create_random(SEED);

        const missed = Array.from({ length: CASES }, () => {
            const from = create_spot(random);
            const [x, y, z] = create_spot(random);
            const way = normalize([x, Math.abs(y), z]);
            const [long, wide] = [1 + 30 * random(), 0.2 + 2 * random()];
            const bound = bound_beam(from, way, long, wide);
            const across = normalize(cross(way, [0, 0, 1]));
            const aside = turn_vector(across, turn_about(way, 6 * random()));
            const along = add(from, scale(way, long * random()));

            return is_within(bound, add(along, scale(aside, wide * random())));
        }).filter((held) => !held);

        expect(missed).toEqual([]);
    });

    test('the bounding box does not extend past the length or the width of the beam', () => {
        const bound = bound_beam([1, 2, 3], [1, 0, 0], 10, 0.5);

        expect(is_within(bound, [11, 2, 3])).toBe(true);
        expect(is_within(bound, [11.1, 2, 3])).toBe(false);
        expect(is_within(bound, [0.9, 2, 3])).toBe(false);
        expect(is_within(bound, [6, 2.6, 3])).toBe(false);
    });
});

describe('bound_cube', () => {
    test('the bounding box has the size, the position and the rotation of the cube', () => {
        const turn = turn_about([0, 0, 1], Math.PI / 4);
        const [bound] = bound_cube({ size: 1, spot: [5, 0, 0], turn } as never, 3);
        assert(bound !== undefined, 'the bounding box of the cube is missing');

        expect(bound.index).toBe(3);
        expect(is_within(bound, [5 + 1.41, 0, 0])).toBe(true);
        expect(is_within(bound, [5 + 1.42, 0, 0])).toBe(false);
        expect(is_within(bound, [6, 1, 0])).toBe(false);
    });

    test('returns an empty list for a cube of size 0', () => {
        const cube = { size: 0, spot: [0, 0, 0], turn: QUATERNION_STILL } as never;

        expect(bound_cube(cube, 0)).toEqual([]);
    });
});

describe('describe_bounds', () => {
    test('returns the size, position, rotation, index and airy flag of each bounding box', () => {
        const turn = turn_about([0, 1, 0], 0.5);

        const bounds: readonly Bound[] = [
            { airy: false, index: 5, size: [1, 2, 3], spot: [4, 5, 6], turn },
            { airy: true, index: 0, size: [7, 8, 9], spot: [1, 0, 2], turn: QUATERNION_STILL },
        ];

        const values = describe_bounds(bounds);

        expect(values['u_bound_count']).toBe(2);
        expect(row_of(values['u_bound_sizes'], 0)).toEqual([1, 2, 3, 0]);
        expect(row_of(values['u_bound_sizes'], 1)).toEqual([7, 8, 9, 1]);
        expect(row_of(values['u_bound_spots'], 0)).toEqual([4, 5, 6, 5]);
        expect(row_of(values['u_bound_turns'], 0)).toEqual(turn.map(Math.fround));
        expect(row_of(values['u_bound_turns'], 1)).toEqual([0, 0, 0, 1]);
    });

    test('throws for more than BOUND_TOTAL bounding boxes', () => {
        const bound = bound_beam([0, 0, 0], [1, 0, 0], 1, 1);

        const crowd = Array.from({ length: BOUND_TOTAL + 1 }, () => bound);

        expect(() => describe_bounds(crowd)).toThrow();
    });
});
