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
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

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
    assert(is_vector(way, side), 'aiming needs two directions');
    assert(length(cross(way, side)) > 0, 'the two directions are the same');

    const ahead = normalize(way);
    const across = normalize(subtract(side, scale(ahead, dot(side, ahead))));

    return [ahead, across, cross(ahead, across)];
}

export function align(from: Vector, to: Vector): Basis {
    assert(length(from) > 0, 'a direction has a length');
    assert(length(to) > 0, 'a direction has a length');

    const axis = cross(from, to);
    const size = length(axis);

    if (size < 0.000001) return BASIS_STILL;

    return spin(axis, Math.atan2(size, dot(from, to)) / DEGREE);
}

export function bend(from: Vector, goal: Vector, { give, lower, pole, upper }: Limb): Bend {
    assert(is_vector(from, goal, pole), 'a limb reaches from one place to another');
    assert(Math.min(lower, upper) > 0, 'a limb has two parts');
    assert(give >= 0, 'a limb gives a little or not at all');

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
    assert(is_basis(from, to), 'a blend needs two turns');
    assert(share >= 0, 'a share is never negative');
    assert(share <= 1, 'a share is never more than one');

    const [x, y] = [0, 1].map((axis) => {
        const start = scale(from[axis as 0 | 1], 1 - share);

        return add(start, scale(to[axis as 0 | 1], share));
    }) as [Vector, Vector];

    return aim(x, y);
}

export function flip(turn: Basis): Basis {
    assert(is_basis(turn), 'only a turn can be undone');

    const [x, y, z] = turn;

    return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]];
}

export function is_basis(...turns: readonly Basis[]): boolean {
    assert(turns.length > 0, 'there is no turn to check');

    return turns.every(([x, y, z]) => (
        Number.isFinite(x[0] + x[1] + x[2] + y[0] + y[1] + y[2] + z[0] + z[1] + z[2])
    ));
}

export function rotate(turn: Basis, vector: Vector): Vector {
    assert(is_basis(turn), 'a rotation needs a turn');
    assert(is_vector(vector), 'a rotation needs a vector');

    const [x, y, z] = turn;
    const [a, b, c] = vector;

    return [
        x[0] * a + y[0] * b + z[0] * c,
        x[1] * a + y[1] * b + z[1] * c,
        x[2] * a + y[2] * b + z[2] * c,
    ];
}

export function spin(axis: Vector, degrees: number): Basis {
    assert(length(axis) > 0, 'a spin needs an axis');
    assert(Number.isFinite(degrees), 'a spin needs an angle');

    const [x, y, z] = normalize(axis);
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
    assert(far >= 0, 'a limb reaches some way or none');
    assert(long > 0, 'a limb has a length');
    assert(give < 1, 'a limb gives less than all of its length');

    const slack = long * give;
    const firm = long - slack;
    const most = long * REACH_MOST;

    if (far <= firm) return Math.min(far, most);

    const eased = slack > 0 ? firm + slack * (1 - Math.exp((firm - far) / slack)) : long;

    return Math.min(eased, most);
}

export function tilt(pitch: number, yaw = 0, roll = 0): Basis {
    assert(Number.isFinite(pitch), 'a tilt needs a pitch');
    assert(Number.isFinite(yaw), 'a tilt needs a yaw');
    assert(Number.isFinite(roll), 'a tilt needs a roll');

    const [across, up, ahead] = BASIS_STILL;

    return turn(turn(spin(up, yaw), spin(across, pitch)), spin(ahead, roll));
}

export function turn(outer: Basis, inner: Basis): Basis {
    assert(is_basis(outer, inner), 'two turns are combined into one');

    return [rotate(outer, inner[0]), rotate(outer, inner[1]), rotate(outer, inner[2])];
}
