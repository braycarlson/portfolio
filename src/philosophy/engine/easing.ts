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
    assert(Number.isFinite(from.speed + from.value + goal), 'a spring needs a start and a goal');
    assert(rate > 0, 'the rate is not positive');
    assert(elapsed >= 0, 'time ran backwards');
    assert(drag < 1, 'a spring with that much drag does not bob');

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
    assert(low <= high, 'the range is empty');
    assert(Number.isFinite(value), 'only a number can be clamped');

    return Math.min(high, Math.max(low, value));
}

export function ease(value: number, goal: number, rate: number, elapsed: number): number {
    assert(Number.isFinite(value + goal), 'easing goes from one number to another');
    assert(rate >= 0, 'the rate is negative');
    assert(elapsed >= 0, 'time ran backwards');

    return mix(goal, value, Math.exp(-rate * elapsed));
}

export function glide(clock: number, seconds: number): number {
    assert(clock >= 0, 'something glides on after it is let go');
    assert(seconds > 0, 'it takes time to stop');

    const moved = clock * Math.max(0, 1 - clock / seconds) ** 2;
    assert(moved < seconds, 'it glides too far');

    return moved;
}

export function mix(from: number, to: number, share: number): number {
    assert(Number.isFinite(from + to + share), 'a mix needs two numbers and a share');

    const mixed = from + (to - from) * share;
    assert(Number.isFinite(mixed), 'the mix is out of range');

    return mixed;
}

export function mix_vector(from: Vector, to: Vector, share: number): Vector {
    assert(from.length === to.length, 'a mix needs two vectors');
    assert(Number.isFinite(share), 'a mix needs a share');

    const x = from[0] + (to[0] - from[0]) * share;
    const y = from[1] + (to[1] - from[1]) * share;
    const z = from[2] + (to[2] - from[2]) * share;
    assert(Number.isFinite(x + y + z), 'the mix is out of range');

    return [x, y, z];
}

export function smooth(low: number, high: number, value: number): number {
    assert(low < high, 'the range is empty');
    assert(Number.isFinite(value), 'only a number can be smoothed');

    const share = clamp((value - low) / (high - low), 0, 1);
    const eased = share * share * (3 - 2 * share);
    assert(eased >= 0, 'the share is negative');

    return eased;
}

export function spring(from: Sprung, goal: number, rate: number, elapsed: number): Sprung {
    assert(Number.isFinite(from.speed + from.value + goal), 'a spring needs a start and a goal');
    assert(rate > 0, 'the rate is not positive');
    assert(elapsed >= 0, 'time ran backwards');

    const { speed, value } = from;
    const apart = value - goal;
    const push = speed + rate * apart;
    const left = Math.exp(-rate * elapsed);

    return {
        speed: (speed - rate * push * elapsed) * left,
        value: goal + (apart + push * elapsed) * left,
    };
}
