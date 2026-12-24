import { KIT_PLAIN } from '@/explainers/engine/kit';
import { BALL_SIZE } from '@/explainers/engine/measures';
import { create_roll, create_wait, type Leg, type Mover } from '@/explainers/engine/mover';
import { count_from, create_row } from '@/explainers/engine/path';
import { create_step, Scene, type SceneSource } from '@/explainers/engine/scene';
import { at, type Vector } from '@/explainers/engine/vector';
import { SUNK_SECONDS } from '@/explainers/engine/world';
import { assert } from '@/utils/assert';
import type { CloseUp, Framing } from '@/explainers/engine/framing';

const EDGE_LEAN = 0.32;
const LOOSE = 6;
const LOOSE_SECONDS = 0.7;
const SINKS_FROM = LOOSE - 4;
const STONES = create_row(-7.6, 0, 16);
const STONE_LAST = STONES.length - 1;
const TRAIL = 0.42;

const GAP_SPOT: Vector = Object.freeze([at(STONES, LOOSE).x, 0.2, 0] as const);

const CLOSE_LOOSE: CloseUp = Object.freeze({
    about: GAP_SPOT,
    path: [[20.4, 4.6, 0], [21.5, 0, 1.1]] as const,
    wall: [
        [GAP_SPOT[0] - 3, 0, 0.6],
        [GAP_SPOT[0] - 2.4, 1, -0.9],
        [GAP_SPOT[0] - 1.7, 2.6, 0],
        [GAP_SPOT[0] + 1.2, 0, 0.6],
    ] as const,
    zoom_max: 1.25,
});

const FRAMING: Framing = Object.freeze({
    approach: STONES,
    landscape: { fov: 38, pitch: 11, target: [7, 1.2, 0], yaw: 56 } as const,
    path: [[20.4, 4.6, 0], [21.5, 0, 1.1]] as const,
    portrait: { fov: 40, pitch: 20, target: [7, 1.2, 0], yaw: 60 } as const,
    wall: [[-1.5, 0, 0.6], [0.2, 1, -0.9], [0.4, 2.4, 0], [4.4, 0, 0.6]] as const,
});

class ReturnValuesScene extends Scene {
    private ball = this.world.spare();
    private near = false;

    public static readonly seconds = Object.freeze([12, 10, 14, 8]);

    public readonly steps = Object.freeze([
        create_step(() => this.cross(), () => this.pose_loose()),
        create_step(() => this.jump_blind(), () => this.pose_blind()),
        create_step(() => this.look_first(), () => this.pose_look()),
        create_step(() => this.rest(), () => this.pose_end()),
    ]);

    private cross(): void {
        const wait = this.start();
        const { ball, world } = this;

        world.send(ball, wait + 0.4, [
            create_wait(1.3, () => this.sink()),
            create_wait(1.3, () => this.raise()),
            create_wait(0.2),
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private jump_blind(): void {
        const wait = this.start();
        const { ball, world } = this;

        world.send(ball, wait + 0.4, [
            ...this.reach_edge(ball),
            ...world.dive(ball, LOOSE - 1, GAP_SPOT),
            create_wait(0.9, () => this.raise()),
            create_wait(1.4, () => this.move_back()),
        ]);
    }

    private look_first(): void {
        const wait = this.start();
        const { ball, world } = this;
        const over = [EDGE_LEAN, 0] as const;

        world.send(ball, wait + 0.4, [
            ...this.reach_edge(ball),
            create_wait(0.3),
            create_roll(0.6, over),
            create_roll(0.7, over),
            create_roll(0.6, [0, 0]),
            create_wait(0.4, () => this.raise()),
            create_wait(LOOSE_SECONDS + 0.15),
            ...world.hops(ball, count_from(LOOSE - 1, LOOSE + 1), { rests: true }),
            create_wait(0, () => this.move_back()),
            ...world.hops(ball, count_from(LOOSE + 1, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private move_back(): void {
        this.near = false;
    }

    private pose_blind(): void {
        this.world.stones.send(LOOSE, null);
        this.world.stones.cross(count_from(0, LOOSE - 1), TRAIL);
        this.near = true;
        this.world.dunk(this.ball, GAP_SPOT[0], 0);
    }

    private pose_end(): void {
        this.world.stones.cross(count_from(0, STONE_LAST), TRAIL);
        this.world.fill_glass(this.ball);
    }

    private pose_look(): void {
        this.world.stones.send(LOOSE, null);
        this.world.stones.cross(count_from(0, LOOSE - 1), TRAIL);
        this.near = true;
        this.ball.rest_on(this.world.stones.ground(LOOSE - 1), BALL_SIZE);
    }

    private pose_loose(): void {
        this.world.stones.cross(count_from(0, LOOSE), TRAIL);
        this.ball.rest_on(this.world.stones.ground(LOOSE), BALL_SIZE);
    }

    private raise(delay = 0): void {
        assert(delay >= 0, 'the stone can not rise before it is told to');

        this.world.stones.send(LOOSE, at(STONES, LOOSE), { delay, seconds: LOOSE_SECONDS });
    }

    private reach_edge(ball: Mover): readonly Leg[] {
        assert(ball.size >= 0, 'the ball has no size');

        const { world } = this;

        return [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, SINKS_FROM)),
            create_wait(0, () => {
                this.near = true;
                this.sink();
            }),
            ...world.hops(ball, count_from(SINKS_FROM, LOOSE - 1)),
        ];
    }

    private rest(): void {
        const { ball, world } = this;
        const home = world.is_home(ball) ? ball.size > 0 : false;

        if (!home) this.look_first();
    }

    private sink(): void {
        this.world.stones.send(LOOSE, null, { seconds: LOOSE_SECONDS });
    }

    private start(): number {
        const { world } = this;
        const wait = world.restart();
        this.ball = world.spare();
        this.near = false;
        this.raise(wait > 0 ? wait + SUNK_SECONDS : 0);
        world.stones.trail = TRAIL;

        return wait;
    }

    public override get close_up(): CloseUp | null {
        return this.near ? CLOSE_LOOSE : null;
    }

    public override get focus(): Vector {
        return this.ball.size > 0 ? this.ball.spot : GAP_SPOT;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.near = false;
        stones.arrange(STONES);
        stones.finish();
    }
}

export const RETURN_VALUES: SceneSource = Object.freeze({
    kit: KIT_PLAIN,
    scene: ReturnValuesScene,
});
