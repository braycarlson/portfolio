import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { wrap } from '../engine/wrap';

const GEAR_PICTURES = 18;
const GEAR_TURN = 90;
const HALF = 24;
const HAND_PICTURES = 48;
const ROD_LONG = Object.freeze({ rod: 227, short: 162 });
const ROD_MIDDLE = 6;
const ROD_STEP = 2;

export type Gear = 'big' | 'middle' | 'small';
export type Hand = 'hour' | 'minute';
export type Rod = keyof typeof ROD_LONG;

export function spin(gear: Gear, place: Vector, angle: number): Sprite {
    assert(gear.length > 0, 'a wheel has a size');
    assert(place[1] > 0, 'the wheel lies on the ground');
    assert(Number.isFinite(angle), 'the wheel is turned by nothing');

    const picture = Math.floor(wrap(angle, GEAR_TURN) / GEAR_TURN * GEAR_PICTURES);

    return {
        cast: 0,
        frame: find_thing('clock', `gear-${gear}-${picture % GEAR_PICTURES}`),
        place,
        sheet: 'clock',
    };
}

export function swing(place: Vector, angle: number, rod: Rod = 'rod'): Sprite {
    assert(place[1] > ROD_LONG[rod], 'the pendulum hits the ground');
    assert(Number.isFinite(place[0] + place[2]), 'the pendulum hangs nowhere');
    assert(Math.abs(angle) <= ROD_MIDDLE * ROD_STEP, 'the pendulum swings too far');

    const step = Math.round(angle / ROD_STEP);

    return {
        cast: 0,
        frame: find_thing('clock', `${rod}-${step + ROD_MIDDLE}`),
        place,
        sheet: 'clock',
    };
}

export function turn(hand: Hand, place: Vector, angle: number): Sprite {
    assert(hand.length > 0, 'a hand has a name');
    assert(place[1] > 0, 'the hand lies on the ground');
    assert(Number.isFinite(angle), 'the hand points nowhere');

    const picture = Math.round(wrap(angle, 360) / 360 * HAND_PICTURES) % HAND_PICTURES;
    const flip = picture > HALF;

    return {
        cast: 0,
        flip,
        frame: find_thing('clock', `${hand}-${flip ? HAND_PICTURES - picture : picture}`),
        place,
        sheet: 'clock',
    };
}
