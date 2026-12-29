import { assert } from '@/assert';
import {
    add,
    at,
    dot,
    is_vector,
    scale,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';

export const DISTANCE = 1500;
export const FAR = 9000;
export const NEAR = 60;
export const PITCH = 0.24;

const PITCH_MOST = 1.2;
const RIGHT: Vector = Object.freeze([1, 0, 0] as const);

export interface Camera {
    readonly focus: Vector;
    readonly pitch?: number;
    readonly tall: number;
    readonly wide?: number;
}

export interface Seat {
    readonly aspect: number;
    readonly center: Pair;
    readonly lean: Pair;
}

export interface View {
    readonly eye: Vector;
    readonly matrix: Float32Array;
    readonly slant: Pair;
}

export function create_view(camera: Camera, { aspect, center, lean }: Seat): View {
    assert(is_vector(camera.focus), 'the camera focus is not a valid vector');
    assert(camera.tall > 0, 'the view height of the camera is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(Math.hypot(...center) < 2, 'the view center is out of range');
    assert(Math.hypot(...lean) < DISTANCE, 'the camera shift is not less than the view distance');

    const { focus, pitch = PITCH, tall } = camera;
    const slant: Pair = [Math.cos(pitch), Math.sin(pitch)];
    const ahead: Vector = [0, -slant[1], -slant[0]];
    const up: Vector = [0, slant[0], -slant[1]];
    const back = add(focus, scale(ahead, -DISTANCE));
    const eye = add(back, add(scale(RIGHT, lean[0]), scale(up, lean[1])));
    assert(pitch > 0, 'the camera pitch is not positive');
    assert(pitch < PITCH_MOST, 'the camera pitch is not less than the maximum');

    const half = tall / 2 / DISTANCE;
    const depth = (FAR + NEAR) / (FAR - NEAR);

    const across = center[0] + lean[0] / DISTANCE / half / aspect;
    const along = center[1] + lean[1] / DISTANCE / half;

    const rows = [
        [...find_row(RIGHT, ahead, 1 / (half * aspect), across)],
        [...find_row(up, ahead, 1 / half, along)],
        [...scale(ahead, depth)],
        [...ahead],
    ];

    for (const [index, row] of rows.entries()) {
        const near = index === 2 ? 2 * FAR * NEAR / (FAR - NEAR) : 0;
        row.push(-dot([at(row, 0), at(row, 1), at(row, 2)], eye) - near);
    }

    const matrix = Float32Array.from({ length: 16 }, (_, index) => (
        rows[index % 4]?.[index >> 2] ?? 0
    ));

    return { eye, matrix, slant };
}

function find_row(axis: Vector, ahead: Vector, by: number, shift: number): Vector {
    assert(is_vector(axis, ahead), 'the axis or the view direction is not a valid vector');
    assert(by > 0, 'the scale factor is not positive');
    assert(Number.isFinite(shift), 'the shift of the picture is not finite');

    return add(scale(axis, by), scale(ahead, shift));
}
