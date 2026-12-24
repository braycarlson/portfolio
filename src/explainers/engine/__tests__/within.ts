import { assert } from '@/utils/assert';
import { at, is_vector, subtract, turn_vector, type Vector } from '../vector';
import type { Bound } from '../bounds';

const TINY = 1e-6;

export function is_within({ size, spot, turn }: Bound, place: Vector): boolean {
    assert(size.every((half) => half > 0), 'a box has a size');
    assert(is_vector(spot, place), 'a box and a place are somewhere');
    assert(turn.every(Number.isFinite), 'a box is turned some way');

    const back = [-turn[0], -turn[1], -turn[2], turn[3]] as const;
    const own = turn_vector(subtract(place, spot), back);

    return own.every((part, axis) => Math.abs(part) <= at(size, axis) + TINY);
}
