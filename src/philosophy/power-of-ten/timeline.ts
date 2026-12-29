import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

const ROUNDS_TO = 600;
const ROUNDS_TO_HANDHELD = 100;
const START_REACH = 6;

export interface Span {
    readonly left: number;
    readonly right: number;
}

export interface Spot {
    readonly share: number;
    readonly step: number;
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

export function round_played(played: number, handheld: boolean): number {
    assert(played >= 0, 'a step can not be played less than not at all');
    assert(typeof handheld === 'boolean', 'the device is held in a hand or it is not');

    const rounds_to = handheld ? ROUNDS_TO_HANDHELD : ROUNDS_TO;
    const rounded = Math.round(played * rounds_to) / rounds_to;
    assert(rounded <= 1, 'a step can not be played beyond its end');

    return rounded;
}
