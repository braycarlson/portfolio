import { clamp } from '@/explainers/engine/easing';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

const START_REACH = 6;

export interface Part {
    readonly from: number;
    readonly length: number;
}

export interface Span {
    readonly left: number;
    readonly right: number;
}

export interface Spot {
    readonly share: number;
    readonly step: number;
}

export function find_parts(seconds: readonly number[]): readonly Part[] {
    assert(seconds.length > 0, 'the timeline has no steps');
    assert(seconds.every((length) => length > 0), 'a step takes time');

    const total = seconds.reduce((sum, length) => sum + length, 0);

    return seconds.map((length, index) => ({
        from: seconds.slice(0, index).reduce((sum, before) => sum + before, 0) / total,
        length: length / total,
    }));
}

export function find_played(parts: readonly Part[], { share, step }: Spot): number {
    assert(step < parts.length, 'the timeline has no such step');
    assert(share >= 0, 'a step can not be played less than not at all');
    assert(share <= 1, 'a step can not be played more than to its end');

    const { from, length } = at(parts, step);
    const played = from + share * length;
    assert(Number.isFinite(played), 'the timeline has no length');

    return played;
}

export function find_spot(spans: readonly Span[], x: number): Spot {
    assert(spans.length > 0, 'the timeline has no steps');
    assert(Number.isFinite(x), 'the pointer is somewhere');

    const begun = spans.filter(({ left }) => left - START_REACH <= x);
    const step = Math.max(0, begun.length - 1);
    const { left, right } = at(spans, step);
    const share = x - left <= START_REACH ? 0 : clamp((x - left) / (right - left), 0, 1);

    return { share, step };
}
