import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { mix, mix_vector } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import {
    add,
    at,
    distance,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { ARM_IDLE, LEG_IDLE } from '../band/music';
import { aim, BASIS_STILL, tilt } from '../engine/basis';
import { Figure, swing_hand, type Arm, type Curl, type Stance } from '../engine/figure';
import { create_spots } from './chance';
import { create_library } from './fakes';
import { find_rig, read_fixed, read_joint, read_tip } from './joints';
import type { Cast } from '../engine/cast';
import address from '../scenes/zero-copy/pair.bin?url';
import layout from '../scenes/zero-copy/pair.json';

const CASES = 120;
const FEET = create_spots(71, CASES, 3);
const PALMS = create_spots(72, CASES, 1);
const WAYS = create_spots(73, CASES, 1);

const STANDING: Stance = Object.freeze({
    arms: { Left: ARM_IDLE, Right: ARM_IDLE },
    chest: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
    head: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
    hips: BASIS_STILL,
    legs: {
        Left: { ...LEG_IDLE, ankle: [1.2, 0.92, 0] },
        Right: { ...LEG_IDLE, ankle: [-1.2, 0.92, 0] },
    },
    place: [0, 9.2, -0.65],
    shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
} as const);

function create_arm(index: number, curls: readonly Curl[]): Arm {
    assert(index < CASES, 'the arm index is out of range');
    assert(curls.length === 5, 'the number of curls is not 5');

    const [way, palm] = aim(at(WAYS, index), at(PALMS, index));

    return { ...ARM_IDLE, curls, palm, spread: 3, thumb: [0, 0], way };
}

function read_legs(index: number): Stance['legs'] {
    assert(index < CASES, 'the stance index is out of range');

    const [x, y, z] = at(FEET, index);
    const [ahead, high] = [z * 0.8, Math.abs(y) * 0.3];

    return {
        Left: { ...LEG_IDLE, ankle: [1.2 + x * 0.3, 0.92 + high, ahead] },
        Right: { ...LEG_IDLE, ankle: [-1.2 + x * 0.2, 0.92, -ahead * 0.7] },
    };
}

async function load_pair(): Promise<Cast> {
    const pair = await create_library().load(layout, address);
    assert(pair.layout.rigs?.length === 2, 'the cast does not have 2 rigs');
    pair.put([0, 0, 0], 0);

    return pair;
}

const cast = await load_pair();

afterAll(() => { mock.restore(); });

describe('an arm', () => {
    test('move_arm places the wrist at the requested position', () => {
        const figure = new Figure(cast, 'a_');
        const { hands } = find_rig(cast, 'a_');
        const curls = ARM_IDLE.curls;
        const random = create_random(74);
        figure.pose(STANDING);

        for (let index = 0; index < CASES; index += 1) {
            const arm = create_arm(index, curls);
            const reach = scale(normalize(at(PALMS, index)), mix(1.2, 4.7, random()));
            const wrist = add(figure.where('LeftArm'), reach);
            const place = add(wrist, scale(arm.way, hands.Left.size));
            figure.move_arm('Left', { ...arm, place });

            expect(distance(read_joint(cast, 'a_', 'LeftHand'), wrist)).toBeLessThan(1e-4);
        }
    });

    test('move_arm sets the same pose as pose with the same arm', () => {
        const [one, other] = [new Figure(cast, 'a_'), new Figure(cast, 'a_')];
        const arm = { ...create_arm(3, ARM_IDLE.curls), place: [4, 12, 3] } as const;
        one.pose({ ...STANDING, arms: { ...STANDING.arms, Right: arm } });
        const together = Array.from(cast.poses);
        other.pose(STANDING);
        other.move_arm('Right', arm);

        expect(Array.from(cast.poses)).toEqual(together);
    });

    test('the path of swing_hand is not closer to the shoulder than its nearer end', () => {
        const shoulder: Vector = [2, 14, 0];
        const out: Vector = [0.8, 0, 0.6];

        for (let index = 1; index < CASES; index += 1) {
            const from = add(shoulder, scale(at(WAYS, index - 1), 4));
            const to = add(shoulder, scale(at(WAYS, index), 4));
            const least = Math.min(distance(from, shoulder), distance(to, shoulder));
            const swing = { out, shoulder };

            expect(distance(swing_hand(from, to, 0, swing), from)).toBeLessThan(1e-9);
            expect(distance(swing_hand(from, to, 1, swing), to)).toBeLessThan(1e-9);

            for (const share of [0.2, 0.4, 0.6, 0.8]) {
                const far = distance(swing_hand(from, to, share, swing), shoulder);

                expect(far).toBeGreaterThanOrEqual(least - 1e-9);
            }
        }
    });
});

describe('a finger', () => {
    test.each([1, 2, 3, 4])('point places the tip of finger %d at the goal', (finger) => {
        const figure = new Figure(cast, 'a_');
        const goal: Vector = [2.6, 12.4, 4.1];
        const curls = ARM_IDLE.curls;
        figure.pose(STANDING);

        for (let index = 0; index < 20; index += 1) {
            const arm = create_arm(index, curls);
            const place = figure.point('Left', arm, finger, goal);
            figure.move_arm('Left', { ...arm, place });

            if (distance(figure.where('LeftArm'), figure.where('LeftHand')) > 4.8) continue;

            expect(distance(read_tip(cast, 'a_', 'Left', finger), goal)).toBeLessThan(1e-4);
        }
    });

    test.each([0, 1, 2, 3, 4])('touch bends finger %d until its tip is at the goal', (finger) => {
        const figure = new Figure(cast, 'a_');
        const random = create_random(75 + finger);
        figure.pose(STANDING);

        for (let index = 0; index < 20; index += 1) {
            const curl: Curl = [mix(-20, 22, random()), mix(5, 35, random()), 14, 0];
            const curls = ARM_IDLE.curls.map((old, slot) => slot === finger ? curl : old);
            const arm = {
                ...create_arm(index, curls),
                place: [3, 12.4, 3.6],
                thumb: [14, -6],
            } as const;
            figure.move_arm('Left', arm);
            const goal = read_tip(cast, 'a_', 'Left', finger);
            const found = figure.touch('Left', arm, {
                bent: [curl[1], curl[2]],
                finger,
                goal,
                pad: 0,
            });
            const touching = curls.map((old, slot) => slot === finger ? found : old);
            figure.move_arm('Left', { ...arm, curls: touching });

            expect(distance(read_tip(cast, 'a_', 'Left', finger), goal)).toBeLessThan(1e-4);
        }
    });

    test('touch throws for a goal behind the knuckle', () => {
        const figure = new Figure(cast, 'a_');
        const arm = { ...create_arm(0, ARM_IDLE.curls), place: [3, 12.4, 3.6] } as const;
        figure.pose(STANDING);
        figure.move_arm('Left', arm);
        const goal = read_joint(cast, 'a_', 'LeftHand');

        expect(() => figure.touch('Left', arm, { bent: [20, 14], finger: 1, goal, pad: 0 }))
            .toThrow('not in front of the knuckle');
    });
});

describe('read_highest', () => {
    test.each(['a_', 'b_'])('returns the maximum hip height for the feet of %s', (prefix) => {
        const figure = new Figure(cast, prefix);

        for (let index = 0; index < CASES; index += 1) {
            const legs = read_legs(index);
            const high = figure.read_highest(STANDING.place, legs);
            const [x, , z] = STANDING.place;
            figure.pose({ ...STANDING, legs, place: [x, high, z] });
            const missed = [
                distance(read_joint(cast, prefix, 'LeftFoot'), legs.Left.ankle),
                distance(read_joint(cast, prefix, 'RightFoot'), legs.Right.ankle),
            ];
            figure.pose({ ...STANDING, legs, place: [x, high + 0.12, z] });
            const lifted = [
                distance(read_joint(cast, prefix, 'LeftFoot'), legs.Left.ankle),
                distance(read_joint(cast, prefix, 'RightFoot'), legs.Right.ankle),
            ];

            expect(Math.max(...missed)).toBeLessThan(1e-4);
            expect(Math.max(...lifted)).toBeGreaterThan(0.01);
        }
    });
});

test('drape hangs the skirt from the waist toward the middle between the knees', () => {
    const figure = new Figure(cast, 'b_');
    const waist = cast.read_rest('b_skirt');
    const { names, rest } = find_rig(cast, 'b_');
    const knees = mix_vector(
        at(rest, names.indexOf('LeftLeg')),
        at(rest, names.indexOf('RightLeg')),
        0.5,
    );

    for (let index = 0; index < CASES; index += 1) {
        const legs = read_legs(index);
        const hips = tilt(0, at(FEET, index)[0] * 5, at(FEET, index)[1] * 3);
        const [x, , z] = STANDING.place;
        const place: Vector = [x, figure.read_highest(STANDING.place, legs) - 0.6, z];
        figure.pose({ ...STANDING, hips, legs, place });
        figure.drape('b_skirt', BASIS_STILL);
        const [top, low] = [cast.read_spot('b_skirt'), read_fixed(cast, 'b_skirt', knees)];
        const middle = mix_vector(
            read_joint(cast, 'b_', 'LeftLeg'),
            read_joint(cast, 'b_', 'RightLeg'),
            0.5,
        );
        const [hung, meant] = [subtract(low, top), subtract(middle, top)];

        expect(distance(top, read_fixed(cast, 'b_Hips', waist))).toBeLessThan(1e-4);
        expect(distance(normalize(hung), normalize(meant))).toBeLessThan(1e-4);
    }
});

test('near and toward convert world coordinates to coordinates of the figure', () => {
    const figure = new Figure(cast, 'a_');
    figure.put([3, 0, -7], 130);
    figure.pose(STANDING);

    for (const name of ['Head', 'LeftHand', 'RightFoot']) {
        const world = read_joint(cast, 'a_', name);

        expect(distance(figure.near(world), figure.where(name))).toBeLessThan(1e-4);
    }

    const [hand, foot] = ['LeftHand', 'RightFoot'].map((name) => read_joint(cast, 'a_', name));
    const way = subtract(hand ?? [0, 0, 0], foot ?? [0, 0, 0]);
    const own = subtract(figure.where('LeftHand'), figure.where('RightFoot'));

    expect(distance(figure.toward(way), own)).toBeLessThan(1e-4);
});
