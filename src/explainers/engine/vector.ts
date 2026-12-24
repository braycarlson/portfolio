import { assert } from '@/utils/assert';

export type Pair = readonly [number, number];
export type Quaternion = readonly [number, number, number, number];
export type Vector = readonly [number, number, number];

export const QUATERNION_STILL: Quaternion = Object.freeze([0, 0, 0, 1] as const);
export const VECTOR_UP: Vector = Object.freeze([0, 1, 0] as const);
export const VECTOR_ZERO: Vector = Object.freeze([0, 0, 0] as const);

export function add(left: Vector, right: Vector): Vector {
    assert(is_vector(left, right), 'a sum needs two vectors');

    return [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
}

export function at<Item>(items: ArrayLike<Item>, index: number): Item {
    assert(index < items.length, 'the index is past the end of the list');

    const item = items[index];
    assert(item !== undefined, 'the list has a hole in it');

    return item;
}

export function cross(left: Vector, right: Vector): Vector {
    assert(is_vector(left, right), 'a cross product needs two vectors');

    return [
        left[1] * right[2] - left[2] * right[1],
        left[2] * right[0] - left[0] * right[2],
        left[0] * right[1] - left[1] * right[0],
    ];
}

export function distance(from: Vector, to: Vector): number {
    assert(is_vector(from, to), 'a distance needs two vectors');

    return length(subtract(to, from));
}

export function dot(left: Vector, right: Vector): number {
    assert(is_vector(left, right), 'a dot product needs two vectors');

    const product = left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
    assert(Number.isFinite(product), 'the dot product is out of range');

    return product;
}

export function is_vector(...vectors: readonly Vector[]): boolean {
    assert(vectors.length > 0, 'there is no vector to check');

    return vectors.every((vector) => Number.isFinite(vector[0] + vector[1] + vector[2]));
}

export function length(vector: Vector): number {
    assert(is_vector(vector), 'a length needs a vector');

    return Math.hypot(vector[0], vector[1], vector[2]);
}

export function multiply(left: Quaternion, right: Quaternion): Quaternion {
    assert(left.every(Number.isFinite), 'a turn needs a quaternion');
    assert(right.every(Number.isFinite), 'a turn needs a quaternion');

    const [a, b, c, d] = left;
    const [x, y, z, w] = right;

    return [
        d * x + a * w + b * z - c * y,
        d * y + b * w + c * x - a * z,
        d * z + c * w + a * y - b * x,
        d * w - a * x - b * y - c * z,
    ];
}

export function normalize(vector: Vector): Vector {
    assert(is_vector(vector), 'a direction needs a vector');

    const size = length(vector);
    assert(size > 0, 'a vector without a length has no direction');

    return scale(vector, 1 / size);
}

export function scale(vector: Vector, by: number): Vector {
    assert(is_vector(vector), 'only a vector can be scaled');
    assert(Number.isFinite(by), 'a vector is scaled by a number');

    return [vector[0] * by, vector[1] * by, vector[2] * by];
}

export function subtract(left: Vector, right: Vector): Vector {
    assert(is_vector(left, right), 'a difference needs two vectors');

    return [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
}

export function tilt_to(up: Vector): Quaternion {
    assert(Math.abs(length(up) - 1) < 0.001, 'a tilt needs a direction');
    assert(up[1] > -0.99, 'a tilt can not turn something upside down');

    const [x, y, z] = up;
    const size = Math.sqrt(2 + 2 * y);

    return [z / size, 0, -x / size, size / 2];
}

export function turn_about(axis: Vector, angle: number): Quaternion {
    assert(Math.abs(length(axis) - 1) < 0.001, 'a turn needs an axis');
    assert(Number.isFinite(angle), 'a turn needs an angle');

    const [x, y, z] = scale(axis, Math.sin(angle / 2));

    return [x, y, z, Math.cos(angle / 2)];
}

export function turn_by(turn: Quaternion, angles: Vector): Quaternion {
    assert(turn.every(Number.isFinite), 'a turn needs a quaternion');
    assert(is_vector(angles), 'a turn needs an angle for each axis');

    const angle = length(angles);

    if (angle < 1e-6) return turn;

    const [x, y, z, w] = multiply(turn_about(scale(angles, 1 / angle), angle), turn);
    const size = Math.hypot(x, y, z, w);

    return [x / size, y / size, z / size, w / size];
}

export function turn_vector(vector: Vector, turn: Quaternion): Vector {
    assert(is_vector(vector), 'only a vector can be turned');
    assert(turn.every(Number.isFinite), 'a turn needs a quaternion');

    const axis = [turn[0], turn[1], turn[2]] as const;
    const once = add(cross(axis, vector), scale(vector, turn[3]));

    return add(vector, scale(cross(axis, once), 2));
}
