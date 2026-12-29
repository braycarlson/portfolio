import { assert } from '@/assert';
import { add, is_vector, scale, tilt_to, type Quaternion, type Vector } from './vector';
import type { Uniforms } from './gpu';
import type { Mover } from './mover';

export const BOUND_TOTAL = 16;

export interface Bound {
    readonly airy: boolean;
    readonly index: number;
    readonly size: Vector;
    readonly spot: Vector;
    readonly turn: Quaternion;
}

function pack_rows(rows: readonly (readonly number[])[]): Float32Array {
    assert(rows.length <= BOUND_TOTAL, 'the number of rows exceeds the capacity');

    const packed = new Float32Array(BOUND_TOTAL * 4);
    packed.set(rows.flat());

    return packed;
}

export function bound_beam(from: Vector, way: Vector, long: number, wide: number): Bound {
    assert(is_vector(from, way), 'the origin or the direction of the beam is not a valid vector');
    assert(long > 0, 'the length of the beam is not positive');
    assert(wide > 0, 'the width of the beam is not positive');

    return {
        airy: true,
        index: 0,
        size: [wide, long / 2, wide],
        spot: add(from, scale(way, long / 2)),
        turn: tilt_to(way),
    };
}

export function bound_cube({ size, spot, turn }: Mover, index: number): readonly Bound[] {
    assert(size >= 0, 'the size of the cube is negative');
    assert(is_vector(spot), 'the position of the cube is not a valid vector');
    assert(turn.every(Number.isFinite), 'the rotation of the cube is not finite');
    assert(index < BOUND_TOTAL, 'the index of the bounding box is out of range');

    return size > 0 ? [{ airy: false, index, size: [size, size, size], spot, turn }] : [];
}

export function describe_bounds(bounds: readonly Bound[]): Uniforms {
    assert(bounds.length <= BOUND_TOTAL, 'the number of bounding boxes exceeds the capacity');
    assert(bounds.every(({ size, spot }) => is_vector(size, spot)), 'a bounding box is not finite');
    assert(bounds.every(({ index }) => index < BOUND_TOTAL), 'a bounding box index is too large');

    return {
        u_bound_count: bounds.length,
        u_bound_sizes: pack_rows(bounds.map(({ airy, size }) => [...size, airy ? 1 : 0])),
        u_bound_spots: pack_rows(bounds.map(({ index, spot }) => [...spot, index])),
        u_bound_turns: pack_rows(bounds.map(({ turn }) => turn)),
    };
}
