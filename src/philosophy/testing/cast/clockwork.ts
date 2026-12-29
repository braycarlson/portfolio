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
    assert(gear.length > 0, 'the gear name is empty');
    assert(place[1] > 0, 'the y coordinate of the gear is not positive');
    assert(Number.isFinite(angle), 'the angle of the gear is not finite');

    const picture = Math.floor(wrap(angle, GEAR_TURN) / GEAR_TURN * GEAR_PICTURES);

    return {
        cast: 0,
        frame: find_thing('clock', `gear-${gear}-${picture % GEAR_PICTURES}`),
        place,
        sheet: 'clock',
    };
}

export function swing(place: Vector, angle: number, rod: Rod = 'rod'): Sprite {
    assert(place[1] > ROD_LONG[rod], 'the pivot height is not greater than the rod length');
    assert(Number.isFinite(place[0] + place[2]), 'the position of the pendulum is not finite');
    assert(Math.abs(angle) <= ROD_MIDDLE * ROD_STEP, 'the pendulum angle exceeds the maximum');

    const step = Math.round(angle / ROD_STEP);

    return {
        cast: 0,
        frame: find_thing('clock', `${rod}-${step + ROD_MIDDLE}`),
        place,
        sheet: 'clock',
    };
}

export function turn(hand: Hand, place: Vector, angle: number): Sprite {
    assert(hand.length > 0, 'the name of the clock hand is empty');
    assert(place[1] > 0, 'the y coordinate of the clock hand is not positive');
    assert(Number.isFinite(angle), 'the angle of the clock hand is not finite');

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
