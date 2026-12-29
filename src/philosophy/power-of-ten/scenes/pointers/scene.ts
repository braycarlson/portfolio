import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { BALL_SIZE, MEASURES } from '@/philosophy/engine/measures';
import { create_throw, create_wait } from '@/philosophy/engine/mover';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import walls_hit from '@/philosophy/engine/shaders/walls.hit.glsl?raw';
import walls_light from '@/philosophy/engine/shaders/walls.light.glsl?raw';
import { add, at, is_vector, scale, type Vector } from '@/philosophy/engine/vector';
import { bound_walls, describe_walls, Wall } from '@/philosophy/engine/walls';
import air from './air.glsl?raw';
import beams from './beams.glsl?raw';
import {
    aim_between,
    bound_light,
    describe_light,
    find_arrival,
    LIGHT_HEIGHT,
    measure_mirrors,
    Mirror,
    turn_aside,
} from './mirrors';
import mirrors_props from './mirrors.glsl?raw';
import { describe_shades } from './shades';
import type { Bound } from '@/philosophy/engine/bounds';
import type { Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';

const LIGHT_ASTRAY = 0.35;
const NUDGE_DEGREES = 8;
const SWING_SECONDS = 2.4;
const WALL_X = 14.2;

const BALL_PLACE = Object.freeze({ x: 9, z: 4.4 });
const BALL_SPOT: Vector = Object.freeze([9, MEASURES.stone_top + BALL_SIZE, 4.4] as const);

export const OPENING = Object.freeze({ size: 0.29, spot: [WALL_X, LIGHT_HEIGHT, 0] as const });

const SPOTS: readonly Vector[] = Object.freeze([
    [4.4, LIGHT_HEIGHT, 0],
    [10.4, LIGHT_HEIGHT, -5],
    [-0.4, LIGHT_HEIGHT, -4.2],
    [0.8, LIGHT_HEIGHT, 4.6],
]);

const AIM_STRAIGHT = aim_between(OPENING.spot, at(SPOTS, 0), BALL_SPOT);

const AIMS: readonly Vector[] = Object.freeze([
    aim_between(OPENING.spot, at(SPOTS, 0), at(SPOTS, 1)),
    aim_between(at(SPOTS, 0), at(SPOTS, 1), at(SPOTS, 2)),
    aim_between(at(SPOTS, 1), at(SPOTS, 2), at(SPOTS, 3)),
    aim_between(at(SPOTS, 2), at(SPOTS, 3), BALL_SPOT),
]);

const FRAMING: Framing = Object.freeze({
    landscape: { fov: 36, pitch: 25, target: [9, 1, 0], yaw: 16 } as const,
    path: [
        [-1.8, 0, -4.2],
        [-0.8, 0, 5.4],
        [9, 0, 5.4],
        [10.4, 3.6, -5],
        [20.4, 4.4, 0],
        [21.6, 0, 1],
    ] as const,
    portrait: { fov: 40, pitch: 34, target: [9, 1, 0], yaw: 40 } as const,
    wall: [],
});

class PointersScene extends Scene {
    private ball = this.world.spare();
    private readonly mirrors = SPOTS.map((spot, index) => new Mirror(spot, at(AIMS, index)));
    private readonly random = create_random(3);
    private swing: (() => void) | null = null;
    private swing_seconds = 0;

    private readonly wall = new Wall({
        height: LIGHT_HEIGHT,
        hole: OPENING.size,
        length: 3.4,
        thick: 0.26,
        turned: false,
        x: WALL_X,
        z: 0,
    });

    public static readonly seconds = Object.freeze([9, 12, 9, 9]);

    public readonly steps = Object.freeze([
        create_step(() => this.show_one(), () => this.pose_one()),
        create_step(() => this.show_four(), () => this.pose_four()),
        create_step(() => this.nudge(), () => this.pose_nudged()),
        create_step(() => this.show_one(), () => this.pose_one()),
    ]);

    private hit(spot: Vector): void {
        assert(is_vector(spot), 'the position of the hit is not a valid vector');

        const mirror = at(this.mirrors, 1);
        this.world.pond.cues.add('mirror', spot, 1);
        this.world.shake = 0.3;
        mirror.knock(turn_aside(at(AIMS, 1), NUDGE_DEGREES), 5);
    }

    private later(seconds: number, swing: () => void): void {
        assert(seconds >= 0, 'the number of seconds is negative');

        this.swing = swing;
        this.swing_seconds = seconds;
    }

    private nudge(): void {
        const { world } = this;
        const ready = at(this.mirrors, 3).up;
        const wait = world.restart([this.ball]) + (ready ? 0 : 3);
        const ball = world.spare();
        const center = at(SPOTS, 1);
        const facing = at(AIMS, 1);
        const touch = add(add(center, scale(facing, -BALL_SIZE - 0.08)), [0.3, 0.2, 0.9]);
        const from = add(touch, [3.5, -3.5, -1.5]);
        const to = add(touch, [1.2, -2.1, -0.4]);
        this.raise(ready ? 0 : 0.2);
        at(this.mirrors, 0).face(at(AIMS, 0));

        world.send(ball, wait + 1.2, [
            create_wait(0, () => ball.place(from, BALL_SIZE)),
            create_throw({ from, to: touch, top: touch[1] + 0.25 }, () => this.hit(touch)),
            create_throw({ from: touch, to, top: touch[1] + 0.3 }),
            world.sink(ball),
        ]);
    }

    private pose_four(): void {
        this.set_mirrors(SPOTS.length, at(AIMS, 0));
    }

    private pose_nudged(): void {
        this.pose_four();
        at(this.mirrors, 1).set(true, turn_aside(at(AIMS, 1), NUDGE_DEGREES));
    }

    private pose_one(): void {
        this.set_mirrors(1, AIM_STRAIGHT);
    }

    private raise(delay: number): void {
        assert(delay >= 0, 'the delay is negative');

        for (const [index, mirror] of this.mirrors.entries()) {
            mirror.move(true, delay + 0.35 * index);

            if (index > 0) mirror.face(at(AIMS, index));
        }
    }

    private set_mirrors(total: number, first: Vector): void {
        assert(total <= SPOTS.length, 'there are too many mirrors');
        assert(first.length === 3, 'the mirror direction does not have 3 coordinates');

        for (const [index, mirror] of this.mirrors.entries()) {
            mirror.set(index < total, index === 0 ? first : at(AIMS, index));
        }
    }

    private show_four(): void {
        this.world.restart([this.ball]);
        this.raise(0.2);
        this.later(SWING_SECONDS, () => at(this.mirrors, 0).face(at(AIMS, 0), 2));
    }

    private show_one(): void {
        const wait = this.world.restart([this.ball]);

        for (const mirror of this.mirrors.slice(1)) mirror.move(false, wait);

        this.later(wait + 1.4, () => at(this.mirrors, 0).face(AIM_STRAIGHT, 2));
    }

    public override get bounds(): readonly Bound[] {
        return [...bound_light(this.mirrors, OPENING), ...bound_walls([this.wall])];
    }

    public override get focus(): Vector {
        return at(SPOTS, 0);
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get light(): number {
        const arrival = find_arrival(this.mirrors, { size: BALL_SIZE, spot: this.ball.spot });
        assert(arrival >= 0, 'the share of arriving light is negative');

        return mix(LIGHT_ASTRAY, 1, arrival);
    }

    public override get uniforms(): Uniforms {
        const { mirrors, wall, world } = this;

        return {
            ...describe_light(mirrors),
            ...describe_shades({ balls: world.balls_seen, mirrors, opening: OPENING, wall }),
            ...describe_walls([wall]),
        };
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        for (const mirror of this.mirrors) mirror.advance(paced, this.world.pond, this.random);

        if (!this.swing) return;

        this.swing_seconds -= paced;

        if (this.swing_seconds > 0) return;

        this.swing();
        this.swing = null;
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.swing = null;
        this.wall.set(true);
        this.world.barriers = [this.wall];
        this.set_mirrors(1, turn_aside(AIM_STRAIGHT, -14));
        stones.arrange([BALL_PLACE], { seconds: 1.4 });
        stones.finish();
        this.ball.rest_on(stones.ground(0), BALL_SIZE);
    }
}

export const POINTERS: SceneSource = Object.freeze({
    kit: Object.freeze({
        air,
        constants: measure_mirrors(OPENING, at(SPOTS, 0)),
        light: [walls_light, beams].join('\n'),
        props: [walls_hit, mirrors_props].join('\n'),
    }),
    scene: PointersScene,
});
