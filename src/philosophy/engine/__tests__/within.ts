import { assert } from '@/assert';
import { at, is_vector, subtract, turn_vector, type Vector } from '../vector';
import type { Bound } from '../bounds';

const TINY = 1e-6;

export function is_within({ size, spot, turn }: Bound, place: Vector): boolean {
    assert(size.every((half) => half > 0), 'the size of the bounding box is not positive');
    assert(is_vector(spot, place), 'a position is not a valid vector');
    assert(turn.every(Number.isFinite), 'the rotation of the bounding box is not finite');

    const back = [-turn[0], -turn[1], -turn[2], turn[3]] as const;
    const own = turn_vector(subtract(place, spot), back);

    return own.every((part, axis) => Math.abs(part) <= at(size, axis) + TINY);
}
