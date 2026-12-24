import type { Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

export const FACING = 40;
export const LANE_WIDE = 30;
export const LANES = 6;

const ACROSS: Vector = Object.freeze([0.76604, 0, -0.64279] as const);
const ALONG: Vector = Object.freeze([0.64279, 0, 0.76604] as const);
const KERB: Vector = Object.freeze([3.1, 0, 1.8] as const);
const LANE_FIRST = 17;
const LANE_SECOND = 48;

export function read_lane(lane: number): number {
    assert(lane >= 0, 'the lanes are counted from the kerb');
    assert(lane < LANES, 'the road has six lanes');

    return lane === 0 ? LANE_FIRST : LANE_SECOND + (lane - 1) * LANE_WIDE;
}

export function read_spot(along: number, across: number, high = 0): Vector {
    assert(Number.isFinite(along), 'a street is measured along the kerb');
    assert(Number.isFinite(across), 'a street is measured from the kerb');
    assert(Number.isFinite(high), 'a place has a height');

    return [
        KERB[0] + ALONG[0] * along + ACROSS[0] * across,
        high,
        KERB[2] + ALONG[2] * along + ACROSS[2] * across,
    ];
}
