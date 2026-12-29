import { assert } from '@/assert';
import type { Vector } from './vector';

export interface Sprung {
    readonly speed: number;
    readonly value: number;
}

export function bob(
    from: Sprung,
    goal: number,
    rate: number,
    elapsed: number,
    drag = 0.35,
): Sprung {
    assert(Number.isFinite(from.speed + from.value + goal), 'the start or the goal is not finite');
    assert(rate > 0, 'the rate is not positive');
    assert(elapsed >= 0, 'the elapsed time is negative');
    assert(drag < 1, 'the drag is not less than 1');

    const apart = from.value - goal;
    const fading = drag * rate;
    const swing = rate * Math.sqrt(1 - drag ** 2);
    const left = Math.exp(-fading * elapsed);
    const near = left * Math.cos(swing * elapsed);
    const far = left * Math.sin(swing * elapsed) / swing;

    return {
        speed: from.speed * near - (rate ** 2 * apart + fading * from.speed) * far,
        value: goal + apart * near + (from.speed + fading * apart) * far,
    };
}

export function clamp(value: number, low: number, high: number): number {
    assert(low <= high, 'the lower limit is greater than the upper limit');
    assert(Number.isFinite(value), 'the value is not finite');

    return Math.min(high, Math.max(low, value));
}

export function ease(value: number, goal: number, rate: number, elapsed: number): number {
    assert(Number.isFinite(value + goal), 'the value or the goal is not finite');
    assert(rate >= 0, 'the rate is negative');
    assert(elapsed >= 0, 'the elapsed time is negative');

    return mix(goal, value, Math.exp(-rate * elapsed));
}

export function glide(clock: number, seconds: number): number {
    assert(clock >= 0, 'the elapsed time is negative');
    assert(seconds > 0, 'the duration is not positive');

    const moved = clock * Math.max(0, 1 - clock / seconds) ** 2;
    assert(moved < seconds, 'the distance is not less than the duration');

    return moved;
}

export function mix(from: number, to: number, share: number): number {
    assert(Number.isFinite(from + to + share), 'the start, the end or the share is not finite');

    const mixed = from + (to - from) * share;
    assert(Number.isFinite(mixed), 'the mixed value is not finite');

    return mixed;
}

export function mix_vector(from: Vector, to: Vector, share: number): Vector {
    assert(from.length === to.length, 'the vectors have different dimensions');
    assert(Number.isFinite(share), 'the share is not finite');

    const x = from[0] + (to[0] - from[0]) * share;
    const y = from[1] + (to[1] - from[1]) * share;
    const z = from[2] + (to[2] - from[2]) * share;
    assert(Number.isFinite(x + y + z), 'the mixed vector is not finite');

    return [x, y, z];
}

export function smooth(low: number, high: number, value: number): number {
    assert(low < high, 'the lower limit is not less than the upper limit');
    assert(Number.isFinite(value), 'the value is not finite');

    const share = clamp((value - low) / (high - low), 0, 1);
    const eased = share * share * (3 - 2 * share);
    assert(eased >= 0, 'the eased share is negative');

    return eased;
}

export function spring(from: Sprung, goal: number, rate: number, elapsed: number): Sprung {
    assert(Number.isFinite(from.speed + from.value + goal), 'the start or the goal is not finite');
    assert(rate > 0, 'the rate is not positive');
    assert(elapsed >= 0, 'the elapsed time is negative');

    const { speed, value } = from;
    const apart = value - goal;
    const push = speed + rate * apart;
    const left = Math.exp(-rate * elapsed);

    return {
        speed: (speed - rate * push * elapsed) * left,
        value: goal + (apart + push * elapsed) * left,
    };
}
