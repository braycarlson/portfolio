import { assert } from '@/assert';
import {
    cross,
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import type { Uniforms } from './gpu';

const FAR = 1200;
const NEAR = 3;

export interface Shot {
    readonly angle: number;
    readonly eye: Vector;
    readonly goal: Vector;
    readonly shift: Pair;
}

export interface View {
    readonly ahead: Vector;
    readonly eye: Vector;
    readonly lens: readonly [number, number, number, number];
    readonly matrix: Float32Array;
    readonly right: Vector;
    readonly up: Vector;
}

export function create_view({ angle, eye, goal, shift }: Shot, aspect: number): View {
    assert(angle > 0, 'the angle of the shot is not positive');
    assert(is_vector(eye, goal), 'the eye or the goal is not a valid vector');
    assert(Number.isFinite(shift[0] + shift[1]), 'the shift of the shot is not finite');
    assert(aspect > 0, 'the aspect ratio is not positive');

    const ahead = normalize(subtract(goal, eye));
    const right = normalize(cross(ahead, VECTOR_UP));
    const up = cross(right, ahead);
    const tall = Math.tan(angle * Math.PI / 360);
    const lens = [tall * aspect, tall, shift[0], shift[1]] as const;
    const depth = (FAR + NEAR) / (FAR - NEAR);

    const rows = [
        place(scale(right, 1 / lens[0]), scale(ahead, shift[0]), eye),
        place(scale(up, 1 / lens[1]), scale(ahead, shift[1]), eye),
        [...scale(ahead, depth), -dot(ahead, eye) * depth - 2 * FAR * NEAR / (FAR - NEAR)],
        [...ahead, -dot(ahead, eye)],
    ];

    const matrix = Float32Array.from({ length: 16 }, (_, index) => (
        rows[index % 4]?.[index >> 2] ?? 0
    ));

    return { ahead, eye, lens, matrix, right, up };
}

export function read_rays({ ahead, eye, lens, right, up }: View): Uniforms {
    assert(is_vector(ahead, eye, right, up), 'a vector of the view is not valid');
    assert(lens[1] > 0, 'the view height is not positive');

    return { u_ahead: ahead, u_eye: eye, u_lens: lens, u_right: right, u_up: up };
}

function place(axis: Vector, shift: Vector, eye: Vector): readonly number[] {
    assert(is_vector(axis, shift, eye), 'the axis, shift or eye is not a valid vector');

    const row: Vector = [axis[0] + shift[0], axis[1] + shift[1], axis[2] + shift[2]];

    return [...row, -dot(row, eye)];
}
