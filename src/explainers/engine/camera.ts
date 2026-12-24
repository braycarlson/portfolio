import { assert } from '@/utils/assert';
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
    assert(basis.length === 9, 'a basis has three axes');

    return [
        [at(basis, 0), at(basis, 1), at(basis, 2)],
        [at(basis, 3), at(basis, 4), at(basis, 5)],
        [at(basis, 6), at(basis, 7), at(basis, 8)],
    ];
}

function pack({ distance, fov, pitch, shift, target, yaw, zoom }: Lens): readonly number[] {
    assert(is_vector(target), 'the camera looks at a spot');
    assert(Math.min(distance, fov, zoom) > 0, 'a lens has a distance, an angle, and a zoom');
    assert(Number.isFinite(pitch + yaw + shift[0] + shift[1]), 'a lens has a direction');

    return [distance, fov, pitch, ...shift, ...target, yaw, zoom];
}

function unpack(values: readonly number[]): Lens {
    assert(values.length === 10, 'a lens has ten values');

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
    assert(Number.isFinite(offset[0] + offset[1]), 'whatever is seen is some way off');
    assert(half > 0, 'the picture has no size');
    assert(Number.isFinite(shift), 'the picture is shifted by some share');

    const [far, depth] = offset;
    const low = half * (1 + shift);
    const high = half * (1 - shift);

    const room = Math.min(
        (far + low * depth) / Math.hypot(1, low),
        (high * depth - far) / Math.hypot(1, high),
    );

    assert(Number.isFinite(room), 'the picture has no edges');

    return room;
}

export function find_water(look: Look, spot: Pair): Pair | null {
    assert(look.basis.length === 9, 'a basis has three axes');
    assert(Number.isFinite(spot[0] + spot[1]), 'a spot on the picture has two coordinates');

    const [right, up, forward] = axes_of(look);
    const [wide, tall, x, y] = look.frame;
    const across = scale(right, (spot[0] - x) * wide);
    const ray = add(add(across, scale(up, (spot[1] - y) * tall)), forward);

    if (ray[1] > -0.01) return null;

    const reach = -look.eye[1] / ray[1];

    return [look.eye[0] + ray[0] * reach, look.eye[2] + ray[2] * reach];
}

export function is_inside(look: Look, spot: Vector, size: number): boolean {
    assert(look.basis.length === 9, 'a basis has three axes');
    assert(is_vector(spot), 'only something at a spot can be seen');
    assert(size > 0, 'only something with a size can be seen');

    const [right, up, forward] = axes_of(look);
    const [wide, tall, x, y] = look.frame;
    const offset = subtract(spot, look.eye);
    const depth = dot(offset, forward);
    const across = room_beside([dot(offset, right), depth], wide, x);
    const along = room_beside([dot(offset, up), depth], tall, y);

    return Math.min(across, along, depth) >= size;
}

export function look_through(lens: Lens, aspect: number, shaken: Vector = STILL): Look {
    assert(lens.zoom > 0, 'a lens makes things bigger or smaller');
    assert(aspect > 0, 'the picture has no width');
    assert(is_vector(shaken), 'the camera is shaken some way');

    const { forward, right, up } = axes_at(lens.yaw, lens.pitch);
    const tall = tall_at(lens.fov) / lens.zoom;

    return {
        basis: [...right, ...up, ...forward],
        eye: add(eye_at(lens), shaken),
        frame: [tall * aspect, tall, ...lens.shift],
    };
}

export function project(look: Look, point: Vector): Pair {
    assert(look.basis.length === 9, 'a basis has three axes');
    assert(is_vector(point), 'only a point can be projected');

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
        assert(goal.distance > 0, 'the camera stands back from what it looks at');
        assert(rate > 0, 'the camera has to move at some speed');
        assert(elapsed >= 0, 'time ran backwards');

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
        assert(Math.max(Math.abs(goal[0]), Math.abs(goal[1])) <= 1, 'the camera leans too far');

        this.lean_goal = goal;
    }

    public look(aspect: number, shake: number, time: number): Look {
        assert(aspect > 0, 'the picture has no width');
        assert(shake >= 0, 'a shake can not be negative');
        assert(time >= 0, 'time starts at zero');

        const lens = unpack(this.springs.map(({ value }) => value));
        const yaw = lens.yaw + this.lean[0] * LEAN_YAW;
        const pitch = lens.pitch + this.lean[1] * LEAN_PITCH;
        const jolt = shake * SHAKE_REACH;
        const shaken = [0, jolt * Math.sin(time * 61), jolt * Math.sin(time * 47 + 1)] as const;

        return look_through({ ...lens, pitch, yaw }, aspect, shaken);
    }

    public snap(goal: Lens): void {
        assert(goal.distance > 0, 'the camera stands back from what it looks at');

        this.springs = pack(goal).map((value) => ({ speed: 0, value }));
    }
}
