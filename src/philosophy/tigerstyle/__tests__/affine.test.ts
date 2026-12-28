import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { add, at, distance, subtract, type Vector } from '@/philosophy/engine/vector';
import {
    chain,
    create_affine,
    is_affine,
    move_pivot,
    read_shift,
    read_turn,
} from '../engine/affine';
import { rotate, spin, turn, type Basis } from '../engine/basis';
import { Joints, type Joint } from '../engine/joints';
import { create_spots, find_worst } from './chance';

const CASES = 300;
const PARENTS = Object.freeze([-1, 0, 1, 2, 1, 4, 0, 6, 7, 3]);
const TINY = 1e-9;

const AXES = create_spots(81, CASES, 1);
const REST = create_spots(82, PARENTS.length, 4);
const SHIFTS = create_spots(83, CASES, 9);
const SPOTS = create_spots(84, CASES, 9);

function read_basis(index: number): Basis {
    assert(index >= 0, 'the turns are counted from zero');

    return spin(at(AXES, index % CASES), index * 37 % 360);
}

function measure_turn(one: Basis, other: Basis): number {
    assert(one.length === 3, 'a turn has three sides');
    assert(other.length === 3, 'a turn has three sides');

    return Math.max(...one.map((side, axis) => distance(side, at(other, axis))));
}

function place_joint(slot: number, seed: number): Joint {
    assert(seed >= 0, 'the poses are counted from zero');
    assert(slot < PARENTS.length, 'the player has no such joint');

    const line: number[] = [];

    for (let next = slot; next >= 0; next = at(PARENTS, next)) {
        assert(line.length < PARENTS.length, 'a joint hangs on itself');
        line.unshift(next);
    }

    let place = at(SHIFTS, seed);
    let turned = read_basis(seed);

    for (const next of line.slice(1)) {
        const reach = subtract(at(REST, next), at(REST, at(PARENTS, next)));
        place = add(place, rotate(turned, reach));
        turned = turn(turned, read_basis(seed + next));
    }

    return { place, turned };
}

describe('a turn and a shift in twelve numbers', () => {
    test('are chained as two turns and two shifts are', () => {
        const worst = find_worst(CASES - 1, (index) => {
            const [outer, inner] = [read_basis(index), read_basis(index + 1)];
            const [shift, held] = [at(SHIFTS, index), at(SHIFTS, index + 1)];
            const into = create_affine();
            chain(into, create_affine(outer, shift), create_affine(inner, held));

            return Math.max(
                measure_turn(read_turn(into), turn(outer, inner)),
                distance(read_shift(into), add(shift, rotate(outer, held))),
            );
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('turn about a pivot that goes where the joint is', () => {
        const worst = find_worst(CASES - 1, (index) => {
            const [pivot, place, spot] = [
                at(SPOTS, index),
                at(SHIFTS, index),
                at(SPOTS, index + 1),
            ];

            const turned = read_basis(index);
            const into = create_affine();
            move_pivot(into, create_affine(turned, place), pivot);

            const moved = add(rotate(read_turn(into), spot), read_shift(into));
            const wanted = add(place, rotate(turned, subtract(spot, pivot)));

            return distance(moved, wanted);
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('are refused when a number is missing', () => {
        const broken = create_affine();
        broken[7] = NaN;

        expect(is_affine(create_affine())).toBe(true);
        expect(is_affine(broken)).toBe(false);
    });
});

describe('the joints of a player', () => {
    test('hang on one another as if each were placed from the hips', () => {
        const joints = new Joints(PARENTS, REST);

        const worst = find_worst(CASES - PARENTS.length, (seed) => {
            joints.put(0, { place: at(SHIFTS, seed), turned: read_basis(seed) });

            for (let slot = 1; slot < PARENTS.length; slot += 1) {
                joints.follow(slot, read_basis(seed + slot));
            }

            return Math.max(...PARENTS.map((_, slot) => {
                const [found, wanted] = [joints.read_joint(slot), place_joint(slot, seed)];

                return Math.max(
                    distance(found.place, wanted.place),
                    measure_turn(found.turned, wanted.turned),
                );
            }));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('are never read or followed before they are placed', () => {
        const joints = new Joints(PARENTS, REST);
        const place: Vector = [1, 2, 3];

        expect(() => joints.read(3)).toThrow('never placed');
        expect(() => { joints.follow(2, read_basis(1)); }).toThrow('never placed');

        joints.put(1, { place, turned: read_basis(1) });
        joints.follow(2, read_basis(2));

        expect(joints.read_joint(1).place).toEqual(place);
        expect(PARENTS.map((_, slot) => joints.has(slot)).indexOf(true)).toBe(1);
        expect(joints.has(2)).toBe(true);
    });
});
