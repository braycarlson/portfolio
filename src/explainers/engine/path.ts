import { assert } from '@/utils/assert';
import { STONE_STRIDE } from './measures';
import type { StonePlace } from './stones';

export function count_from(first: number, last: number): readonly number[] {
    assert(first <= last, 'the path runs backwards');

    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export function create_row(x: number, z: number, total: number): readonly StonePlace[] {
    assert(Number.isFinite(x + z), 'a row starts at a spot');
    assert(total > 0, 'a row has at least one stone');

    return Array.from({ length: total }, (_, index) => ({ x: x + STONE_STRIDE * index, z }));
}
