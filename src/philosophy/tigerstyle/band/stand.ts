import { assert } from '@/assert';
import { add, is_vector, subtract, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL, is_basis, rotate, type Basis } from '../engine/basis';

export interface Stand {
    readonly foot: Vector;
    readonly lean: Basis;
    readonly shift: Vector;
}

export const STAND_STILL: Stand = Object.freeze({
    foot: VECTOR_ZERO,
    lean: BASIS_STILL,
    shift: VECTOR_ZERO,
});

export function hold_place(place: Vector, { foot, lean, shift }: Stand): Vector {
    assert(is_vector(foot, place, shift), 'a stand holds something somewhere');
    assert(is_basis(lean), 'a stand leans some way or stands upright');

    return add(add(foot, shift), rotate(lean, subtract(place, foot)));
}
