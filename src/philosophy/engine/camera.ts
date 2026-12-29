import { assert } from '@/assert';
import { ease, spring, type Sprung } from './easing';
import { axes_at, eye_at, tall_at, type Lens } from './framing';
import { add, at, dot, is_vector, scale, subtract, type Pair, type Vector } from './vector';

const LEAN_PITCH = 1.3;
const LEAN_RATE = 3;
const LEAN_YAW = 2.4;
const SHAKE_REACH = 0.035;
const STILL: Vector = Object.freeze([0, 0, 0] as const);

export interface Look {
    readonly basis: readonly number[];
    readonly eye: Vector;
    readonly frame: readonly [number, number, number, number];
}

function axes_of({ basis }: Look): readonly [Vector, Vector, Vector] {
    assert(basis.length === 9, 'the basis does not have 9 elements');

    return [
        [at(basis, 0), at(basis, 1), at(basis, 2)],
        [at(basis, 3), at(basis, 4), at(basis, 5)],
        [at(basis, 6), at(basis, 7), at(basis, 8)],
    ];
}

function pack({ distance, fov, pitch, shift, target, yaw, zoom }: Lens): readonly number[] {
    assert(is_vector(target), 'the camera target is not a valid vector');
    assert(Math.min(distance, fov, zoom) > 0, 'the distance, fov or zoom is not positive');
    assert(Number.isFinite(pitch + yaw + shift[0] + shift[1]), 'an angle or shift is not finite');

    return [distance, fov, pitch, ...shift, ...target, yaw, zoom];
}

function unpack(values: readonly number[]): Lens {
    assert(values.length === 10, 'the lens does not have 10 values');

    return {
        distance: at(values, 0),
        fov: at(values, 1),
        pitch: at(values, 2),
        shift: [at(values, 3), at(values, 4)],
        target: [at(values, 5), at(values, 6), at(values, 7)],
        yaw: at(values, 8),
        zoom: at(values, 9),
    };
}

function room_beside(offset: Pair, half: number, shift: number): number {
    assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
    assert(half > 0, 'the half extent of the view is not positive');
    assert(Number.isFinite(shift), 'the shift of the view is not finite');

    const [far, depth] = offset;
    const low = half * (1 + shift);
    const high = half * (1 - shift);

    const room = Math.min(
        (far + low * depth) / Math.hypot(1, low),
        (high * depth - far) / Math.hypot(1, high),
    );

    assert(Number.isFinite(room), 'the distance to the edge of the view is not finite');

    return room;
}

export function find_water(look: Look, spot: Pair): Pair | null {
    assert(look.basis.length === 9, 'the basis does not have 9 elements');
    assert(Number.isFinite(spot[0] + spot[1]), 'the screen position is not finite');

    const [right, up, forward] = axes_of(look);
    const [wide, tall, x, y] = look.frame;
    const across = scale(right, (spot[0] - x) * wide);
    const ray = add(add(across, scale(up, (spot[1] - y) * tall)), forward);

    if (ray[1] > -0.01) return null;

    const reach = -look.eye[1] / ray[1];

    return [look.eye[0] + ray[0] * reach, look.eye[2] + ray[2] * reach];
}

export function is_inside(look: Look, spot: Vector, size: number): boolean {
    assert(look.basis.length === 9, 'the basis does not have 9 elements');
    assert(is_vector(spot), 'the position is not a valid vector');
    assert(size > 0, 'the size of the object is not positive');

    const [right, up, forward] = axes_of(look);
    const [wide, tall, x, y] = look.frame;
    const offset = subtract(spot, look.eye);
    const depth = dot(offset, forward);
    const across = room_beside([dot(offset, right), depth], wide, x);
    const along = room_beside([dot(offset, up), depth], tall, y);

    return Math.min(across, along, depth) >= size;
}

export function look_through(lens: Lens, aspect: number, shaken: Vector = STILL): Look {
    assert(lens.zoom > 0, 'the zoom of the lens is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(is_vector(shaken), 'the shake offset is not a valid vector');

    const { forward, right, up } = axes_at(lens.yaw, lens.pitch);
    const tall = tall_at(lens.fov) / lens.zoom;

    return {
        basis: [...right, ...up, ...forward],
        eye: add(eye_at(lens), shaken),
        frame: [tall * aspect, tall, ...lens.shift],
    };
}

export function project(look: Look, point: Vector): Pair {
    assert(look.basis.length === 9, 'the basis does not have 9 elements');
    assert(is_vector(point), 'the point is not a valid vector');

    const [right, up, forward] = axes_of(look);
    const [wide, tall, x, y] = look.frame;
    const offset = subtract(point, look.eye);
    const depth = Math.max(dot(offset, forward), 0.01);

    return [dot(offset, right) / (depth * wide) + x, dot(offset, up) / (depth * tall) + y];
}

export class Camera {
    private lean: Pair = [0, 0];
    private lean_goal: Pair = [0, 0];
    private springs: readonly Sprung[] = [];

    public advance(goal: Lens, rate: number, elapsed: number): void {
        assert(goal.distance > 0, 'the camera distance is not positive');
        assert(rate > 0, 'the rate of the camera is not positive');
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (this.springs.length === 0) this.snap(goal);

        const goals = pack(goal);

        this.springs = this.springs.map(
            (from, index) => spring(from, at(goals, index), rate, elapsed),
        );

        this.lean = [
            ease(this.lean[0], this.lean_goal[0], LEAN_RATE, elapsed),
            ease(this.lean[1], this.lean_goal[1], LEAN_RATE, elapsed),
        ];
    }

    public lean_to(goal: Pair): void {
        assert(Math.max(Math.abs(goal[0]), Math.abs(goal[1])) <= 1, 'the lean is out of range');

        this.lean_goal = goal;
    }

    public look(aspect: number, shake: number, time: number): Look {
        assert(aspect > 0, 'the aspect ratio is not positive');
        assert(shake >= 0, 'the shake strength is negative');
        assert(time >= 0, 'the time is negative');

        const lens = unpack(this.springs.map(({ value }) => value));
        const yaw = lens.yaw + this.lean[0] * LEAN_YAW;
        const pitch = lens.pitch + this.lean[1] * LEAN_PITCH;
        const jolt = shake * SHAKE_REACH;
        const shaken = [0, jolt * Math.sin(time * 61), jolt * Math.sin(time * 47 + 1)] as const;

        return look_through({ ...lens, pitch, yaw }, aspect, shaken);
    }

    public snap(goal: Lens): void {
        assert(goal.distance > 0, 'the camera distance is not positive');

        this.springs = pack(goal).map((value) => ({ speed: 0, value }));
    }
}
