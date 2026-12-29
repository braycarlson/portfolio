import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import {
    at,
    cross,
    distance,
    dot,
    length,
    multiply,
    normalize,
    scale,
    subtract,
    turn_about,
    turn_vector,
    type Quaternion,
    type Vector,
} from '@/philosophy/engine/vector';
import {
    aim,
    align,
    bend,
    blend,
    flip,
    rotate,
    spin,
    stretch,
    swivel,
    tilt,
    turn,
    type Basis,
    type Limb,
} from '../engine/basis';
import { create_spots, find_worst } from './chance';

const CASES = 400;
const DEGREE = Math.PI / 180;
const TINY = 1e-9;

const ANGLES = create_spots(11, CASES, 170);
const AXES = create_spots(12, CASES, 5);
const OTHERS = create_spots(13, CASES, 5);
const SPOTS = create_spots(14, CASES, 5);

function create_limb(index: number, give: number): Limb {
    assert(index >= 0, 'the limb index is negative');
    assert(give >= 0, 'the give of the limb is negative');

    const [upper, lower] = at(ANGLES, index);

    return {
        give,
        lower: 1.5 + Math.abs(lower) / 100,
        pole: at(AXES, index),
        upper: 1.5 + Math.abs(upper) / 100,
    };
}

function is_turn(basis: Basis): boolean {
    assert(basis.length === 3, 'the basis does not have 3 axes');

    const [x, y, z] = basis;
    const sides = [length(x) - 1, length(y) - 1, dot(x, y), distance(cross(x, y), z)];

    return sides.every((off) => Math.abs(off) < TINY);
}

function read_angle(from: Basis, to: Basis): number {
    assert(is_turn(from), 'the first basis is not a rotation');
    assert(is_turn(to), 'the second basis is not a rotation');

    const alike = from.reduce((sum, side, axis) => sum + dot(side, at(to, axis)), 0);
    const angle = Math.acos(Math.min(1, Math.max(-1, (alike - 1) / 2))) / DEGREE;
    assert(angle >= 0, 'the angle is negative');

    return angle;
}

function read_turn(index: number): Quaternion {
    assert(index >= 0, 'the rotation index is negative');

    return turn_about(normalize(at(AXES, index)), at(ANGLES, index)[0] * DEGREE);
}

function read_spin(index: number): Basis {
    assert(index >= 0, 'the rotation index is negative');

    return spin(at(AXES, index), at(ANGLES, index)[0]);
}

describe('spin, turn and flip', () => {
    test('spin matches the rotation of the shared quaternion functions', () => {
        const worst = find_worst(CASES, (index) => {
            const spot = at(SPOTS, index);

            return distance(rotate(read_spin(index), spot), turn_vector(spot, read_turn(index)));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('turn combines two spins into one rotation', () => {
        const worst = find_worst(CASES - 1, (index) => {
            const spot = at(SPOTS, index);
            const [first, second] = [read_spin(index), read_spin(index + 1)];

            return distance(rotate(second, rotate(first, spot)), rotate(turn(second, first), spot));
        });

        expect(worst).toBeLessThan(TINY);
    });

    test('flip returns the inverse rotation', () => {
        const worst = find_worst(CASES, (index) => {
            const [spot, turned] = [at(SPOTS, index), read_spin(index)];

            return distance(rotate(flip(turned), rotate(turned, spot)), spot);
        });

        expect(worst).toBeLessThan(TINY);
    });
});

test('tilt applies the roll first, then the pitch and then the yaw', () => {
    const worst = find_worst(CASES, (index) => {
        const [spot, [nod, look, roll]] = [at(SPOTS, index), at(ANGLES, index)];
        const turns = multiply(
            turn_about([0, 1, 0], look * DEGREE),
            multiply(turn_about([1, 0, 0], nod * DEGREE), turn_about([0, 0, 1], roll * DEGREE)),
        );

        return distance(rotate(tilt(nod, look, roll), spot), turn_vector(spot, turns));
    });

    expect(worst).toBeLessThan(1e-8);
});

describe('aim, align and blend', () => {
    test('aim points the first axis along the direction and the second toward the side', () => {
        for (const [index, way] of AXES.entries()) {
            const side = at(OTHERS, index);
            const aimed = aim(way, side);

            expect(is_turn(aimed)).toBe(true);
            expect(distance(aimed[0], normalize(way))).toBeLessThan(TINY);
            expect(dot(aimed[1], side)).toBeGreaterThan(0);
            expect(Math.abs(dot(aimed[2], side))).toBeLessThan(1e-8);
        }
    });

    test('align turns one direction into another by the shortest rotation', () => {
        for (const [index, from] of AXES.entries()) {
            const to = at(OTHERS, index);
            const turned = align(from, to);
            const hinge = cross(from, to);

            expect(distance(rotate(turned, normalize(from)), normalize(to))).toBeLessThan(TINY);
            expect(distance(rotate(turned, hinge), hinge)).toBeLessThan(1e-8);
        }
    });

    test('blend returns a rotation between the two given rotations', () => {
        for (let index = 1; index < CASES; index += 1) {
            const from = read_spin(index - 1);
            const to = turn(read_spin(index - 1), tilt(40, 25, -30));
            const middle = blend(from, to, 0.5);

            expect(is_turn(middle)).toBe(true);
            expect(distance(blend(from, to, 0)[2], from[2])).toBeLessThan(TINY);
            expect(distance(blend(from, to, 1)[2], to[2])).toBeLessThan(TINY);
            expect(dot(middle[0], from[0])).toBeGreaterThan(dot(to[0], from[0]) - TINY);
        }
    });
});

describe('swivel', () => {
    test('rotates by an angle that is proportional to the share', () => {
        const worst = find_worst(CASES - 1, (index) => {
            const [from, to] = [read_spin(index), read_spin(index + 1)];
            const whole = read_angle(from, to);

            return Math.max(...[0, 0.2, 0.5, 0.9, 1].map((share) => {
                const between = swivel(from, to, share);
                expect(is_turn(between)).toBe(true);

                return Math.max(
                    Math.abs(read_angle(from, between) - whole * share),
                    Math.abs(read_angle(between, to) - whole * (1 - share)),
                );
            }));
        });

        expect(worst).toBeLessThan(1e-5);
    });

    test('returns the start rotation when both rotations are equal', () => {
        const from = read_spin(3);

        expect(swivel(from, from, 0.4)).toEqual(from);
    });

    test('throws when the two rotations are 180 degrees apart', () => {
        const from = read_spin(3);

        expect(() => swivel(from, turn(spin([0, 1, 0], 180), from), 0.4)).toThrow('180 degrees');
    });
});

describe('bend and stretch', () => {
    test('bend does not change the length of the two bones', () => {
        for (const [index, goal] of OTHERS.entries()) {
            const [from, limb] = [at(SPOTS, index), create_limb(index, 0.05)];

            if (distance(from, goal) <= Math.abs(limb.upper - limb.lower)) continue;

            const { end, joint } = bend(from, goal, limb);

            expect(distance(from, joint)).toBeCloseTo(limb.upper, 9);
            expect(distance(joint, end)).toBeCloseTo(limb.lower, 9);
        }
    });

    test('bend reaches a goal within range and points at a goal out of range', () => {
        const ends = OTHERS.map((goal, index) => {
            const [from, limb] = [at(SPOTS, index), create_limb(index, 0)];
            const far = distance(from, goal);
            const { end } = bend(from, goal, limb);
            const long = limb.upper + limb.lower;

            if (far < long * 0.999) return distance(end, goal);

            const straight = subtract(end, from);

            return distance(normalize(straight), scale(subtract(goal, from), 1 / far));
        });

        expect(Math.max(...ends)).toBeLessThan(TINY);
    });

    test('bend places the joint on the side of the pole', () => {
        for (const [index, goal] of OTHERS.entries()) {
            const [from, limb] = [at(SPOTS, index), create_limb(index, 0)];
            const { joint } = bend(from, goal, limb);
            const way = normalize(subtract(goal, from));
            const out = subtract(joint, from);
            const aside: Vector = subtract(out, scale(way, dot(out, way)));

            expect(dot(aside, limb.pole)).toBeGreaterThanOrEqual(-TINY);
        }
    });

    test.each([0, 0.05, 0.2])('stretch with give %d is continuous and monotonic', (give) => {
        const long = 4;
        const stride = 0.001;
        const reached = Array.from({ length: 9000 }, (_, index) => (
            stretch(index * stride, long, give)
        ));
        const grown = reached.slice(1).map((far, index) => far - at(reached, index));
        const jolts = grown.slice(1).map((step, index) => Math.abs(step - at(grown, index)));

        expect(Math.min(...grown)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...reached)).toBeLessThan(long);
        expect(at(reached, 1500)).toBeCloseTo(mix(0, 1500 * stride, 1), 9);
        expect(Math.max(...jolts)).toBeLessThan(give > 0 ? stride * 0.05 : stride * 1.01);
    });
});
