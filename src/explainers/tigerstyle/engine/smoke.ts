import { mix_vector } from '@/explainers/engine/easing';
import { distance, is_vector, VECTOR_ZERO } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Source } from './ribbon';

const JUMP_LEAST = 1.2;
const PUFF_SECONDS = 0.02;

export const SOURCE_NONE: Source = Object.freeze({
    breath: 0,
    from: VECTOR_ZERO,
    push: VECTOR_ZERO,
});

export interface Puff {
    readonly source: Source;
    readonly spent: number;
    readonly time: number;
}

export function read_puffs(
    last: Source,
    next: Source,
    spent: number,
    time: number,
): readonly Puff[] {
    assert(is_vector(last.from, next.from), 'the smoke comes from somewhere');
    assert(spent > 0, 'smoke only moves forward');
    assert(Number.isFinite(time), 'the time is not a number');

    const count = Math.ceil(spent / PUFF_SECONDS);
    const slides = last.breath > 0 && distance(last.from, next.from) < JUMP_LEAST;

    return Array.from({ length: count }, (_, index) => {
        const share = (index + 1) / count;
        const from = slides ? mix_vector(last.from, next.from, share) : next.from;

        return {
            source: { ...next, from },
            spent: spent / count,
            time: time - spent * (1 - share),
        };
    });
}
