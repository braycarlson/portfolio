import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { KIT_PLAIN } from '@/philosophy/engine/kit';
import { BALL_SIZE, MEASURES, STONE_STRIDE } from '@/philosophy/engine/measures';
import { create_wait, type Leg } from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type Anchor, type SceneSource } from '@/philosophy/engine/scene';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import type { Framing } from '@/philosophy/engine/framing';

const BOUNCE = 1.1;
const LEAP_RISE = 0.25;
const LEAP_RISE_MAX = 2.6;
const STONES = create_row(2.6, 0, 10);
const STONE_LAST = STONES.length - 1;
const TRAIL = 0.42;

const FRAMING: Framing = Object.freeze({
    landscape: { fov: 32, pitch: 12, target: [11.5, 1, 0], yaw: 14 } as const,
    path: [[1.9, 0, 0.55], [2, 1, -0.9], [20.4, 4.3, 0], [21.6, 0, 0.9]] as const,
    portrait: { fov: 40, pitch: 20, target: [11.5, 1, 0], yaw: 60 } as const,
    wall: [],
});

class PathScene extends Scene {
    private readonly random = create_random(5);
    private stone: number | null = null;
    private wanted: number | null = null;

    protected readonly ball = this.world.spare();
    protected readonly bounce: number | null = BOUNCE;
    protected posed = false;
    protected readonly trail: number = 0;

    public static readonly seconds = Object.freeze([12]);

    public readonly steps = Object.freeze([
        create_step(() => this.walk(), () => this.pose()),
    ]);

    private leap(index: number): void {
        assert(index <= STONE_LAST, 'the stone index is out of range');

        const { ball, world } = this;
        const to = world.standing(index, BALL_SIZE);

        if (ball.size === 0) {
            ball.follow([...world.surface(ball, index), create_wait(0, () => this.reach(index))]);

            return;
        }

        const far = distance(ball.spot, to);
        const clearance = clamp(LEAP_RISE * far, LEAP_RISE, LEAP_RISE_MAX);
        world.dim(1, 1.8);
        this.stone = null;

        const ground = world.stones.ground(index);

        ball.follow([
            ...world.leap(ball, { clearance, ground, to }, () => world.land(index, ball)),
            create_wait(0, () => this.reach(index)),
        ]);
    }

    private reach(index: number | null): void {
        assert(index === null || index <= STONE_LAST, 'the stone index is out of range');

        this.stone = index;
    }

    private visit(index: number): readonly Leg[] {
        assert(index <= STONE_LAST, 'the stone index is out of range');

        const { ball, bounce, world } = this;
        const reached = create_wait(0, () => this.reach(index));

        if (index === 0) return [...world.surface(ball, index), reached];

        const plan = bounce ? { clearance: bounce * (0.9 + 0.2 * this.random()) } : {};

        return [...world.hop(ball, index - 1, index, plan), reached];
    }

    private walk(): void {
        const { ball, world } = this;
        const wait = world.restart();
        world.stones.trail = this.trail;

        world.send(ball, wait + 0.6, [
            ...STONES.flatMap((_, index) => this.visit(index)),
            create_wait(0, () => this.reach(null)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    protected pose(): void {
        this.posed = true;
        this.stone = 0;
        this.ball.rest_on(this.world.stones.ground(0), BALL_SIZE);
    }

    public override get active(): number | null {
        const { size, spot } = this.ball;

        if (size === 0) return null;

        const index = Math.round((spot[0] - at(STONES, 0).x) / STONE_STRIDE);
        const over = index >= 0 ? index <= STONE_LAST : false;

        return over ? index : null;
    }

    public override get anchors(): readonly Anchor[] {
        return STONES.map(({ x, z }) => {
            return { edge: [x, 0, z + MEASURES.stone_half], middle: [x, 0, z] } as const;
        });
    }

    public override get focus(): Vector {
        return this.ball.size > 0 ? this.ball.spot : MEASURES.glass_center;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (this.wanted === null) return;
        if (this.wanted === this.stone) return;
        if (this.ball.busy) return;

        this.leap(this.wanted);
    }

    public override point(index: number | null): void {
        assert(index === null || index <= STONE_LAST, 'the stone index is out of range');

        this.wanted = index;

        if (index === null) return;

        if (this.posed) {
            this.stone = index;
            this.world.lamp = 1;
            this.ball.rest_on(this.world.stones.ground(index), BALL_SIZE);
        } else {
            this.ball.drop();
        }
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.posed = false;
        this.stone = null;
        this.wanted = null;
        stones.trail = this.trail;
        stones.arrange(STONES);
        stones.finish();
    }
}

class PathLitScene extends PathScene {
    protected override readonly bounce = null;
    protected override readonly trail = TRAIL;

    protected override pose(): void {
        this.posed = true;
        this.world.stones.cross(count_from(0, STONE_LAST), TRAIL);
        this.world.fill_glass(this.ball);
    }
}

export const PATH: SceneSource = Object.freeze({ kit: KIT_PLAIN, scene: PathScene });
export const PATH_LIT: SceneSource = Object.freeze({ kit: KIT_PLAIN, scene: PathLitScene });
