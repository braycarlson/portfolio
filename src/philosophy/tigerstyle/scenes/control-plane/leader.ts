import { assert } from '@/assert';
import { mix, mix_vector } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { aim, blend, rotate, type Basis } from '../../engine/basis';
import type { Curl } from '../../engine/figure';
import type { Score } from './score';
import layout from './cast.json';

const BATON_LONG = 3.72;
const REACH = 6.0;
const SHEET_HIGH: Sheet = Object.freeze({
    place: Object.freeze([5.2, 14.9, 0] as const),
    turned: aim([0.88, -0.05, 0.47], [0.05, 1, 0]),
});
const SHEET_HIDDEN: Sheet = Object.freeze({
    place: Object.freeze([-0.3, 8.3, -2.2] as const),
    turned: aim([0.06, 0, 1], [0, 1, 0]),
});
const SHEET_LOW: Sheet = Object.freeze({
    place: Object.freeze([2.3, 8.4, -2.7] as const),
    turned: aim([0.93, -0.30, 0.20], [0.30, 0.95, 0]),
});

export interface Sheet {
    readonly place: Vector;
    readonly turned: Basis;
}

export interface Swing {
    readonly inward: Vector;
    readonly place: Vector;
    readonly way: Vector;
}

export interface Wave {
    readonly curls: readonly Curl[];
    readonly palm: Vector;
    readonly place: Vector;
    readonly way: Vector;
}

const SWING_HIGH: Swing = Object.freeze({
    inward: Object.freeze([0.7, -0.7, 0] as const),
    place: Object.freeze([2.5, 18.2, 1.7] as const),
    way: Object.freeze([-0.25, 0.96, 0.10] as const),
});
const SWING_READY: Swing = Object.freeze({
    inward: Object.freeze([0.6, -0.8, -0.1] as const),
    place: Object.freeze([3.3, 12.7, 2.1] as const),
    way: Object.freeze([0.58, 0.81, -0.05] as const),
});
const SWING_REST: Swing = Object.freeze({
    inward: Object.freeze([0, -0.2, -1] as const),
    place: Object.freeze([0.9, 8.9, 2.3] as const),
    way: Object.freeze([0.62, -0.77, 0.05] as const),
});
const SWING_STRUCK: Swing = Object.freeze({
    inward: Object.freeze([0.1, -1, -0.1] as const),
    place: Object.freeze([4.7, 12.1, 1.4] as const),
    way: Object.freeze([0.97, -0.22, -0.10] as const),
});

const CURLS_OPEN: readonly Curl[] = Object.freeze([
    [4, 10, 8, 0],
    [6, 12, 8, 0],
    [10, 16, 10, 0],
    [14, 20, 12, 0],
    [16, 24, 14, 0],
]);
const CURLS_POINTING: readonly Curl[] = Object.freeze([
    [26, 34, 26, 0],
    [0, 4, 3, 0],
    [62, 82, 44, 0],
    [68, 86, 46, 0],
    [72, 86, 46, 0],
]);
const WAVE_READY: Wave = Object.freeze({
    curls: CURLS_OPEN,
    palm: Object.freeze([0.62, -0.60, 0.50] as const),
    place: Object.freeze([3.6, 12.6, -2.6] as const),
    way: Object.freeze([0.70, 0.70, 0.14] as const),
});

export function mix_curl(from: Curl, to: Curl, share: number): Curl {
    assert(from.length === to.length, 'the numbers of finger joints differ');
    assert(Number.isFinite(share), 'the share is not finite');

    return [
        mix(from[0], to[0], share),
        mix(from[1], to[1], share),
        mix(from[2], to[2], share),
        mix(from[3], to[3], share),
    ];
}

export function read_sheet(share: number, shown = 1): Sheet {
    assert(share >= 0, 'the share is negative');
    assert(share <= 1.01, 'the share is greater than 1.01');
    assert(shown >= 0, 'the visible share of the sheet is negative');
    assert(shown <= 1, 'the visible share of the sheet is greater than 1');

    const place = mix_vector(SHEET_LOW.place, SHEET_HIGH.place, share);
    const turned = blend(SHEET_LOW.turned, SHEET_HIGH.turned, Math.min(1, share));

    return {
        place: mix_vector(SHEET_HIDDEN.place, place, shown),
        turned: blend(SHEET_HIDDEN.turned, turned, shown),
    };
}

export function read_swing(score: Score, shoulder: Vector, goals: readonly Vector[]): Swing {
    assert(score.strikes.length === 2, 'the score does not have strikes for 2 hands');
    assert(shoulder.length === 3, 'the shoulder position does not have 3 coordinates');
    assert(goals.length > 0, 'the list of goals is empty');

    const { checking, high, rest, struck } = score;
    const { player, strength } = at(score.strikes, 0);
    const way = normalize(subtract(at(goals, player), shoulder));
    const cued: Swing = {
        inward: [0, -1, -0.15],
        place: add(shoulder, scale(way, REACH)),
        way: normalize(add(way, [0, 0.08, 0])),
    };
    const swung = mix_swing(mix_swing(SWING_READY, SWING_HIGH, high), SWING_STRUCK, struck);
    const calm = mix_swing(mix_swing(swung, SWING_REST, rest), cued, strength);

    return mix_swing(calm, read_tick(score), Math.min(1, checking));
}

export function read_wave(score: Score, shoulder: Vector, goals: readonly Vector[]): Wave {
    assert(score.strikes.length === 2, 'the score does not have strikes for 2 hands');
    assert(shoulder.length === 3, 'the shoulder position does not have 3 coordinates');
    assert(goals.length > 0, 'the list of goals is empty');

    const { player, strength } = at(score.strikes, 1);
    const way = normalize(subtract(at(goals, player), shoulder));
    const shaped = Math.min(1, strength * 1.6);

    return {
        curls: WAVE_READY.curls.map((curl, finger) => (
            mix_curl(curl, at(CURLS_POINTING, finger), shaped)
        )),
        palm: normalize(mix_vector(WAVE_READY.palm, [0, -1, 0.25], strength)),
        place: mix_vector(WAVE_READY.place, add(shoulder, scale(way, REACH + 0.2)), strength),
        way: normalize(mix_vector(WAVE_READY.way, way, strength)),
    };
}

function mix_swing(from: Swing, to: Swing, share: number): Swing {
    assert(from.place.length === 3, 'the start position does not have 3 coordinates');
    assert(to.place.length === 3, 'the end position does not have 3 coordinates');
    assert(share >= 0, 'the share is negative');

    return {
        inward: mix_vector(from.inward, to.inward, share),
        place: mix_vector(from.place, to.place, share),
        way: normalize(mix_vector(from.way, to.way, share)),
    };
}

function read_tick({ along, sheet, staff }: Score): Swing {
    assert(along >= 0, 'the position along the staff is negative');
    assert(sheet >= 0, 'the lift of the sheet is negative');
    assert(staff >= 0, 'the staff index is negative');

    const { place, turned } = read_sheet(Math.min(1, sheet));
    const { staffs, tick } = layout.page;
    const low = Math.min(Math.floor(staff), staffs.length - 2);
    const high = mix(at(staffs, low), at(staffs, low + 1), staff - low);
    const tip = add(place, rotate(turned, [mix(-1.0, tick - 0.05, along), high - 0.06, 0.14]));
    const way = normalize([0.70, mix(1.15, 0.30, staff / (staffs.length - 1)), -0.50]);

    return {
        inward: [0.35, -0.8, -0.4],
        place: subtract(tip, scale(way, BATON_LONG)),
        way,
    };
}
