import { assert } from '@/utils/assert';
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
    assert(rows.length <= BOUND_TOTAL, 'there are too many things in the water');

    const packed = new Float32Array(BOUND_TOTAL * 4);
    packed.set(rows.flat());

    return packed;
}

export function bound_beam(from: Vector, way: Vector, long: number, wide: number): Bound {
    assert(is_vector(from, way), 'light comes from a spot and goes some way');
    assert(long > 0, 'a beam has a length');
    assert(wide > 0, 'a beam has a width');

    return {
        airy: true,
        index: 0,
        size: [wide, long / 2, wide],
        spot: add(from, scale(way, long / 2)),
        turn: tilt_to(way),
    };
}

export function bound_cube({ size, spot, turn }: Mover, index: number): readonly Bound[] {
    assert(size >= 0, 'the cube has no size');
    assert(is_vector(spot), 'the cube is at a spot');
    assert(turn.every(Number.isFinite), 'the cube is turned some way');
    assert(index < BOUND_TOTAL, 'there is no room for the cube');

    return size > 0 ? [{ airy: false, index, size: [size, size, size], spot, turn }] : [];
}

export function describe_bounds(bounds: readonly Bound[]): Uniforms {
    assert(bounds.length <= BOUND_TOTAL, 'there are too many things in the water');
    assert(bounds.every(({ size, spot }) => is_vector(size, spot)), 'a thing stands at a spot');
    assert(bounds.every(({ index }) => index < BOUND_TOTAL), 'a thing has no bit of its own');

    return {
        u_bound_count: bounds.length,
        u_bound_sizes: pack_rows(bounds.map(({ airy, size }) => [...size, airy ? 1 : 0])),
        u_bound_spots: pack_rows(bounds.map(({ index, spot }) => [...spot, index])),
        u_bound_turns: pack_rows(bounds.map(({ turn }) => turn)),
    };
}
