import { assert } from '@/assert';

export type Pair = readonly [number, number];
export type Quaternion = readonly [number, number, number, number];
export type Vector = readonly [number, number, number];

export const QUATERNION_STILL: Quaternion = Object.freeze([0, 0, 0, 1] as const);
export const VECTOR_UP: Vector = Object.freeze([0, 1, 0] as const);
export const VECTOR_ZERO: Vector = Object.freeze([0, 0, 0] as const);

export function add(left: Vector, right: Vector): Vector {
    assert(left.length === right.length, 'the vectors have different dimensions');

    const x = left[0] + right[0];
    const y = left[1] + right[1];
    const z = left[2] + right[2];
    assert(Number.isFinite(x + y + z), 'the sum is not finite');

    return [x, y, z];
}

export function at<Item>(items: ArrayLike<Item>, index: number): Item {
    assert(index < items.length, 'the index is out of range');

    const item = items[index];
    assert(item !== undefined, 'the item at the index is undefined');

    return item;
}

export function cross(left: Vector, right: Vector): Vector {
    assert(left.length === right.length, 'the vectors have different dimensions');

    const x = left[1] * right[2] - left[2] * right[1];
    const y = left[2] * right[0] - left[0] * right[2];
    const z = left[0] * right[1] - left[1] * right[0];
    assert(Number.isFinite(x + y + z), 'the cross product is not finite');

    return [x, y, z];
}

export function distance(from: Vector, to: Vector): number {
    assert(from.length === to.length, 'the vectors have different dimensions');

    const x = to[0] - from[0];
    const y = to[1] - from[1];
    const z = to[2] - from[2];
    const far = Math.sqrt(x * x + y * y + z * z);
    assert(Number.isFinite(far), 'the distance is not finite');

    return far;
}

export function dot(left: Vector, right: Vector): number {
    assert(left.length === right.length, 'the vectors have different dimensions');

    const product = left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
    assert(Number.isFinite(product), 'the dot product is not finite');

    return product;
}

export function is_vector(...vectors: readonly Vector[]): boolean {
    assert(vectors.length > 0, 'the list of vectors is empty');

    for (const vector of vectors) {
        if (!Number.isFinite(vector[0] + vector[1] + vector[2])) return false;
    }

    return true;
}

export function length(vector: Vector): number {
    assert(vector.length === 3, 'the vector does not have 3 components');

    const x = vector[0];
    const y = vector[1];
    const z = vector[2];
    const long = Math.sqrt(x * x + y * y + z * z);
    assert(Number.isFinite(long), 'the length of the vector is not finite');

    return long;
}

export function multiply(left: Quaternion, right: Quaternion): Quaternion {
    assert(left.every(Number.isFinite), 'the left quaternion is not finite');
    assert(right.every(Number.isFinite), 'the right quaternion is not finite');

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
    assert(vector.length === 3, 'the vector does not have 3 components');

    const size = length(vector);
    assert(size > 0, 'the length of the vector is not positive');

    return scale(vector, 1 / size);
}

export function scale(vector: Vector, by: number): Vector {
    assert(vector.length === 3, 'the vector does not have 3 components');
    assert(Number.isFinite(by), 'the factor is not finite');

    const x = vector[0] * by;
    const y = vector[1] * by;
    const z = vector[2] * by;
    assert(Number.isFinite(x + y + z), 'the scaled vector is not finite');

    return [x, y, z];
}

export function subtract(left: Vector, right: Vector): Vector {
    assert(left.length === right.length, 'the vectors have different dimensions');

    const x = left[0] - right[0];
    const y = left[1] - right[1];
    const z = left[2] - right[2];
    assert(Number.isFinite(x + y + z), 'the difference is not finite');

    return [x, y, z];
}

export function tilt_to(up: Vector): Quaternion {
    assert(Math.abs(length(up) - 1) < 0.001, 'the up direction is not a unit vector');
    assert(up[1] > -0.99, 'the y component of the up direction is not greater than -0.99');

    const [x, y, z] = up;
    const size = Math.sqrt(2 + 2 * y);

    return [z / size, 0, -x / size, size / 2];
}

export function turn_about(axis: Vector, angle: number): Quaternion {
    assert(Math.abs(length(axis) - 1) < 0.001, 'the axis is not a unit vector');
    assert(Number.isFinite(angle), 'the angle is not finite');

    const [x, y, z] = scale(axis, Math.sin(angle / 2));

    return [x, y, z, Math.cos(angle / 2)];
}

export function turn_by(turn: Quaternion, angles: Vector): Quaternion {
    assert(turn.every(Number.isFinite), 'the quaternion is not finite');
    assert(is_vector(angles), 'the rotation angles are not a valid vector');

    const angle = length(angles);

    if (angle < 1e-6) return turn;

    const [x, y, z, w] = multiply(turn_about(scale(angles, 1 / angle), angle), turn);
    const size = Math.hypot(x, y, z, w);

    return [x / size, y / size, z / size, w / size];
}

export function turn_vector(vector: Vector, turn: Quaternion): Vector {
    assert(is_vector(vector), 'the vector is not finite');
    assert(turn.every(Number.isFinite), 'the quaternion is not finite');

    const axis = [turn[0], turn[1], turn[2]] as const;
    const once = add(cross(axis, vector), scale(vector, turn[3]));

    return add(vector, scale(cross(axis, once), 2));
}
