import type { Vector } from '@/philosophy/engine/vector';
import { assert } from '@/assert';

export const FACING = 40;
export const LANE_WIDE = 30;
export const LANES = 6;

const ACROSS: Vector = Object.freeze([0.76604, 0, -0.64279] as const);
const ALONG: Vector = Object.freeze([0.64279, 0, 0.76604] as const);
const KERB: Vector = Object.freeze([3.1, 0, 1.8] as const);
const LANE_FIRST = 17;
const LANE_SECOND = 48;

export function read_lane(lane: number): number {
    assert(lane >= 0, 'the lane index is negative');
    assert(lane < LANES, 'the lane index is out of range');

    return lane === 0 ? LANE_FIRST : LANE_SECOND + (lane - 1) * LANE_WIDE;
}

export function read_spot(along: number, across: number, high = 0): Vector {
    assert(Number.isFinite(along), 'the position along the street is not finite');
    assert(Number.isFinite(across), 'the position across the street is not finite');
    assert(Number.isFinite(high), 'the height is not finite');

    return [
        KERB[0] + ALONG[0] * along + ACROSS[0] * across,
        high,
        KERB[2] + ALONG[2] * along + ACROSS[2] * across,
    ];
}
