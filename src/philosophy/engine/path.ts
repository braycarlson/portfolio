import { assert } from '@/assert';
import { STONE_STRIDE } from './measures';
import type { StonePlace } from './stones';

export function count_from(first: number, last: number): readonly number[] {
    assert(first <= last, 'the first index is greater than the last index');

    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export function create_row(x: number, z: number, total: number): readonly StonePlace[] {
    assert(Number.isFinite(x + z), 'the start of the row is not finite');
    assert(total > 0, 'the number of stones is not positive');

    return Array.from({ length: total }, (_, index) => ({ x: x + STONE_STRIDE * index, z }));
}
