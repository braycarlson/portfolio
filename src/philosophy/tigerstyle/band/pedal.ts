import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { add, at, type Vector } from '@/philosophy/engine/vector';
import { rotate, spin, turn, type Basis } from '../engine/basis';
import { PEDAL } from './kit';
import type { Leg } from '../engine/figure';

const DEEP = 6.5;
const KNEE_OUT = 0.6;
const LANDED = 0.75;
const SHOE_ASIDE = -0.08;
const SHOE_RISE = 4;
const SHOE_TURN = 14;
const SOLE = 0.93;
const STEP_HIGH = 0.55;
const UPWARD: Vector = Object.freeze([0, 1, 0] as const);

const ACROSS: Vector = rotate(spin(UPWARD, PEDAL.turn), [1, 0, 0]);

const FLOOR: Leg = Object.freeze({
    ankle: [1.84, SOLE, -3.23],
    pole: [0.3, 0.4, 1],
    toes: SHOE_RISE,
    yaw: 12 + SHOE_TURN,
} as const);

export const HINGE: Vector = Object.freeze([
    at(PEDAL.hinge, 0),
    at(PEDAL.hinge, 1),
    at(PEDAL.hinge, 2),
] as const);

export function read_board(open: number): Basis {
    assert(open >= 0, 'a pedal only goes down to the floor');
    assert(open <= 1, 'a pedal only comes up so far');

    return spin(ACROSS, DEEP * (1 - open));
}

export function read_tread(tread: number, open: number, raised: number): Leg {
    assert(tread >= 0, 'a foot stands on the floor or on the pedal');
    assert(tread <= 1, 'a foot stands on the floor or on the pedal');
    assert(open >= 0, 'a pedal only goes down to the floor');
    assert(raised >= 0, 'a foot is lifted off the pedal or it rests on it');

    const slope = PEDAL.slope - DEEP * (1 - open - raised);
    const turned = turn(spin(UPWARD, PEDAL.turn), spin([1, 0, 0], -slope));
    const share = smooth(0, LANDED, tread);
    const midway = Math.sin(share * Math.PI);
    const ankle = add(HINGE, rotate(turned, [SHOE_ASIDE, SOLE, PEDAL.tread]));
    const pole = mix_vector(FLOOR.pole, [0.9, 0.4, 1], share);

    return {
        ankle: add(mix_vector(FLOOR.ankle, ankle, share), [0, midway * STEP_HIGH, 0]),
        pole: add(pole, [midway * KNEE_OUT, 0, 0]),
        toes: mix(FLOOR.toes, slope + SHOE_RISE, share),
        yaw: mix(FLOOR.yaw, PEDAL.turn + SHOE_TURN, share),
    };
}

export function read_weight(tread: number): number {
    assert(tread >= 0, 'a foot stands on the floor or on the pedal');
    assert(tread <= 1, 'a foot stands on the floor or on the pedal');

    return smooth(LANDED, 1, tread);
}
