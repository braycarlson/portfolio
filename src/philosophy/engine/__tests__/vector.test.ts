import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random, type Random } from '../random';
import {
    at,
    cross,
    distance,
    dot,
    length,
    multiply,
    normalize,
    tilt_to,
    turn_about,
    turn_vector,
    VECTOR_UP,
    type Quaternion,
    type Vector,
} from '../vector';

const CASES = 400;
const SEED = 7;
const TINY = 1e-9;

const SPOTS = Object.freeze(create_spots(create_random(SEED)));
const TURNS = Object.freeze(create_turns(create_random(SEED + 1)));

function create_spot(random: Random): Vector {
    assert(typeof random === 'function', 'the random source is not a function');

    return [20 * random() - 10, 20 * random() - 10, 20 * random() - 10];
}

function create_spots(random: Random): readonly Vector[] {
    assert(typeof random === 'function', 'the random source is not a function');

    return Array.from({ length: CASES + 1 }, () => create_spot(random));
}

function create_turns(random: Random): readonly Quaternion[] {
    assert(typeof random === 'function', 'the random source is not a function');

    return Array.from({ length: CASES + 1 }, () => {
        return turn_about(normalize(create_spot(random)), 12 * random() - 6);
    });
}

function find_worst(measure: (index: number) => number): number {
    assert(typeof measure === 'function', 'the measure callback is not a function');

    const worst = Math.max(...Array.from({ length: CASES }, (_, index) => measure(index)));
    assert(worst >= 0, 'the largest error is negative');

    return worst;
}

describe('a rotation by a quaternion', () => {
    test('does not change the distance between two points', () => {
        const worst = find_worst((index) => {
            const [one, two, turn] = [at(SPOTS, index), at(SPOTS, index + 1), at(TURNS, index)];
            const after = distance(turn_vector(one, turn), turn_vector(two, turn));

            return Math.abs(after - distance(one, two));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('is reversed by the conjugate quaternion', () => {
        const worst = find_worst((index) => {
            const [x, y, z, w] = at(TURNS, index);
            const there = turn_vector(at(SPOTS, index), [x, y, z, w]);

            return distance(turn_vector(there, [-x, -y, -z, w]), at(SPOTS, index));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('two rotations in sequence equal the rotation by their product', () => {
        const worst = find_worst((index) => {
            const spot = at(SPOTS, index);
            const [first, second] = [at(TURNS, index), at(TURNS, index + 1)];
            const in_a_row = turn_vector(turn_vector(spot, first), second);

            return distance(in_a_row, turn_vector(spot, multiply(second, first)));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('tilt_to rotates VECTOR_UP to the given direction', () => {
        const worst = find_worst((index) => {
            const [x, y, z] = at(SPOTS, index);
            const up = normalize([x, Math.abs(y) + 0.1, z]);

            return distance(turn_vector(VECTOR_UP, tilt_to(up)), up);
        });

        expect(worst).toBeLessThan(TINY);
    });
});

describe('a cross product', () => {
    test('is perpendicular to both vectors', () => {
        const worst = find_worst((index) => {
            const [one, two] = [at(SPOTS, index), at(SPOTS, index + 1)];
            const upright = cross(one, two);

            return Math.max(Math.abs(dot(upright, one)), Math.abs(dot(upright, two)));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('the squares of the cross and dot products of unit vectors add up to 1', () => {
        const worst = find_worst((index) => {
            const [one, two] = [normalize(at(SPOTS, index)), normalize(at(SPOTS, index + 1))];

            return Math.abs(length(cross(one, two)) ** 2 + dot(one, two) ** 2 - 1);
        });

        expect(worst).toBeLessThan(TINY);
    });
});
