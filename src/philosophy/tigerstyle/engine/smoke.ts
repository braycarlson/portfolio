import { assert } from '@/assert';
import { mix_vector } from '@/philosophy/engine/easing';
import { distance, is_vector, VECTOR_ZERO } from '@/philosophy/engine/vector';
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
    assert(is_vector(last.from, next.from), 'the position of a smoke source is not a valid vector');
    assert(spent > 0, 'the elapsed time is not positive');
    assert(Number.isFinite(time), 'the time is not finite');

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
