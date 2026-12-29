import { assert } from '@/assert';
import {
    add,
    cross,
    dot,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';

export type Basis = readonly [Vector, Vector, Vector];

export const BASIS_STILL: Basis = Object.freeze([
    Object.freeze([1, 0, 0] as const),
    Object.freeze([0, 1, 0] as const),
    Object.freeze([0, 0, 1] as const),
] as const);

const DEGREE = Math.PI / 180;
const REACH_MOST = 0.999;

export interface Bend {
    readonly end: Vector;
    readonly joint: Vector;
}

export interface Limb {
    readonly give: number;
    readonly lower: number;
    readonly pole: Vector;
    readonly upper: number;
}

export function aim(way: Vector, side: Vector): Basis {
    assert(is_vector(way, side), 'a direction is not a valid vector');
    assert(length(cross(way, side)) > 0, 'the cross product of the directions is zero');

    const ahead = normalize(way);
    const across = normalize(subtract(side, scale(ahead, dot(side, ahead))));

    return [ahead, across, cross(ahead, across)];
}

export function align(from: Vector, to: Vector): Basis {
    assert(length(from) > 0, 'the start direction has zero length');
    assert(length(to) > 0, 'the end direction has zero length');

    const axis = cross(from, to);
    const size = length(axis);

    if (size < 0.000001) return BASIS_STILL;

    return spin(axis, Math.atan2(size, dot(from, to)) / DEGREE);
}

export function bend(from: Vector, goal: Vector, { give, lower, pole, upper }: Limb): Bend {
    assert(is_vector(from, goal, pole), 'the start, goal or pole is not a valid vector');
    assert(Math.min(lower, upper) > 0, 'the length of a limb segment is not positive');
    assert(give >= 0, 'the give of the limb is negative');

    const path = subtract(goal, from);
    const far = stretch(length(path), upper + lower, give);
    const way = normalize(path);
    const share = (upper * upper + far * far - lower * lower) / (2 * upper * far);
    const side = normalize(subtract(pole, scale(way, dot(pole, way))));
    const out = upper * Math.sqrt(Math.max(0, 1 - share * share));

    return {
        end: add(from, scale(way, far)),
        joint: add(from, add(scale(way, upper * share), scale(side, out))),
    };
}

export function blend(from: Basis, to: Basis, share: number): Basis {
    assert(is_basis(from), 'the start rotation is not a valid basis');
    assert(is_basis(to), 'the end rotation is not a valid basis');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

    const [x, y] = [0, 1].map((axis) => {
        const start = scale(from[axis as 0 | 1], 1 - share);

        return add(start, scale(to[axis as 0 | 1], share));
    }) as [Vector, Vector];

    return aim(x, y);
}

export function flip(turn: Basis): Basis {
    assert(is_basis(turn), 'the rotation is not a valid basis');

    const [x, y, z] = turn;

    return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]];
}

export function is_basis(turn: Basis): boolean {
    assert(turn.length === 3, 'the basis does not have 3 axes');

    const x = turn[0];
    const y = turn[1];
    const z = turn[2];

    return Number.isFinite(x[0] + x[1] + x[2] + y[0] + y[1] + y[2] + z[0] + z[1] + z[2]);
}

export function rotate(turn: Basis, vector: Vector): Vector {
    assert(turn.length === vector.length, 'the sizes of the basis and the vector differ');

    const across = turn[0];
    const up = turn[1];
    const ahead = turn[2];
    const x = across[0] * vector[0] + up[0] * vector[1] + ahead[0] * vector[2];
    const y = across[1] * vector[0] + up[1] * vector[1] + ahead[1] * vector[2];
    const z = across[2] * vector[0] + up[2] * vector[1] + ahead[2] * vector[2];
    assert(Number.isFinite(x + y + z), 'the rotated vector is not finite');

    return [x, y, z];
}

export function spin(axis: Vector, degrees: number): Basis {
    assert(length(axis) > 0, 'the rotation axis has zero length');
    assert(Number.isFinite(degrees), 'the rotation angle is not finite');

    const share = 1 / length(axis);
    const x = axis[0] * share;
    const y = axis[1] * share;
    const z = axis[2] * share;
    const sine = Math.sin(degrees * DEGREE);
    const cosine = Math.cos(degrees * DEGREE);
    const rest = 1 - cosine;

    return [
        [x * x * rest + cosine, x * y * rest + z * sine, x * z * rest - y * sine],
        [x * y * rest - z * sine, y * y * rest + cosine, y * z * rest + x * sine],
        [x * z * rest + y * sine, y * z * rest - x * sine, z * z * rest + cosine],
    ];
}

export function stretch(far: number, long: number, give: number): number {
    assert(far >= 0, 'the distance to the goal is negative');
    assert(long > 0, 'the length of the limb is not positive');
    assert(give < 1, 'the give of the limb is not less than 1');

    const slack = long * give;
    const firm = long - slack;
    const most = long * REACH_MOST;

    if (far <= firm) return Math.min(far, most);

    const eased = slack > 0 ? firm + slack * (1 - Math.exp((firm - far) / slack)) : long;

    return Math.min(eased, most);
}

export function swivel(from: Basis, to: Basis, share: number): Basis {
    assert(is_basis(from), 'the start rotation is not a valid basis');
    assert(is_basis(to), 'the end rotation is not a valid basis');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

    const [x, y, z] = turn(to, flip(from));
    const axis: Vector = [y[2] - z[1], z[0] - x[2], x[1] - y[0]];
    const [sine, cosine] = [length(axis), x[0] + y[1] + z[2] - 1];

    if (sine < 0.000001) {
        assert(cosine > 0, 'the rotations differ by 180 degrees and have no unique shortest path');

        return from;
    }

    return turn(spin(axis, Math.atan2(sine, cosine) / DEGREE * share), from);
}

export function tilt(pitch: number, yaw = 0, roll = 0): Basis {
    assert(Number.isFinite(pitch), 'the pitch angle is not finite');
    assert(Number.isFinite(yaw), 'the yaw angle is not finite');
    assert(Number.isFinite(roll), 'the roll angle is not finite');

    const [across, up, ahead] = BASIS_STILL;

    return turn(turn(spin(up, yaw), spin(across, pitch)), spin(ahead, roll));
}

export function turn(outer: Basis, inner: Basis): Basis {
    assert(outer.length === inner.length, 'the sizes of the two bases differ');

    return [rotate(outer, inner[0]), rotate(outer, inner[1]), rotate(outer, inner[2])];
}
