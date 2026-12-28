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
    assert(is_vector(camera.focus), 'the camera looks at nothing');
    assert(camera.tall > 0, 'the picture has no height');
    assert(aspect > 0, 'the picture has no width');
    assert(Math.hypot(...center) < 2, 'the middle lies outside of the picture');
    assert(Math.hypot(...lean) < DISTANCE, 'the eye leans too far');

    const { focus, pitch = PITCH, tall } = camera;
    const slant: Pair = [Math.cos(pitch), Math.sin(pitch)];
    const ahead: Vector = [0, -slant[1], -slant[0]];
    const up: Vector = [0, slant[0], -slant[1]];
    const back = add(focus, scale(ahead, -DISTANCE));
    const eye = add(back, add(scale(RIGHT, lean[0]), scale(up, lean[1])));
    assert(pitch > 0, 'the eye is below the ground');
    assert(pitch < PITCH_MOST, 'the eye looks straight down');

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
    assert(is_vector(axis, ahead), 'a row of the view has a direction');
    assert(by > 0, 'a row of the view is scaled up or down');
    assert(Number.isFinite(shift), 'the picture is shifted nowhere');

    return add(scale(axis, by), scale(ahead, shift));
}
