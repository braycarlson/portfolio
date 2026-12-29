import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import type { Vector } from '@/philosophy/engine/vector';
import type { Arm, Curl, Leg } from '../engine/figure';

const READY = 0.85;

export interface Bell {
    readonly out: Vector;
    readonly place: Vector;
}

export interface Music {
    readonly beat: number;
    readonly energy: number;
    readonly grown: number;
    readonly light: number;
    readonly time: number;
}

export const CURLS_LOOSE: readonly Curl[] = Object.freeze([
    [10, 14, 10, 0],
    [24, 34, 20, 0],
    [28, 38, 22, 0],
    [32, 42, 24, 0],
    [36, 46, 26, 0],
]);

export const ARM_IDLE: Arm = Object.freeze({
    curls: CURLS_LOOSE,
    palm: Object.freeze([0, -1, 0] as const),
    place: Object.freeze([0, 13, 3] as const),
    pole: Object.freeze([0, -1, 0] as const),
    spread: 0,
    thumb: Object.freeze([0, 0] as const),
    way: Object.freeze([0, 0, 1] as const),
});

export const LEG_IDLE: Leg = Object.freeze({
    ankle: Object.freeze([0, 0.92, 0] as const),
    pole: Object.freeze([0, 0, 1] as const),
    toes: 0,
    yaw: 0,
});

export function read_hands(energy: number): number {
    assert(energy >= 0, 'the energy is negative');
    assert(energy <= 1, 'the energy is greater than 1');

    return smooth(0, READY, energy);
}

export function read_hit(late: number, fade: number): number {
    assert(late >= 0, 'the time since the hit is negative');
    assert(fade > 0, 'the decay rate is not positive');

    const loud = Math.exp(-late * fade);
    assert(loud <= 1, 'the loudness is greater than 1');

    return loud;
}
