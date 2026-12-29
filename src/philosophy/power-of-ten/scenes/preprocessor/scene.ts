import { assert } from '@/assert';
import { bound_cube, type Bound } from '@/philosophy/engine/bounds';
import { create_walls_cube_kit } from '@/philosophy/engine/kits';
import { BALL_SIZE, CUBE_SIZE, MEASURES } from '@/philosophy/engine/measures';
import { create_wait } from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { bound_walls, describe_walls, Wall } from '@/philosophy/engine/walls';
import type { CloseUp, Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';
import type { Vector } from '@/philosophy/engine/vector';

const HIDDEN = 8;
const STONES = create_row(-7.6, 0, 16);
const STONE_LAST = STONES.length - 1;
const STONE_POSED = 4;
const TRAIL = 0.42;

const SCREEN_SHAPE = Object.freeze({
    height: 1.75,
    hole: 0,
    length: 2.9,
    thick: 0.24,
    turned: true,
    x: 6,
    z: 1.7,
});

const CLOSE_GLASS: CloseUp = Object.freeze({
    about: [20.4, 4.2, 0] as const,
    path: [[20.4, 0, -2.9], [20.4, 0, 2.9], [20.4, 4.6, 0]] as const,
    wall: [],
    zoom_max: 1.5,
});

const FRAMING: Framing = Object.freeze({
    approach: STONES,
    landscape: { fov: 36, pitch: 9, target: [9, 1.4, 0], yaw: 28 } as const,
    path: [[-1.2, 0, 0.6], [21.5, 0, 1.1], [20.4, 4.6, 0]] as const,
    portrait: { fov: 40, pitch: 15, target: [9, 1.4, 0], yaw: 50 } as const,
    wall: [],
});

class PreprocessorScene extends Scene {
    private ball = this.world.spare();
    private readonly random = create_random(9);
    private readonly screen = new Wall(SCREEN_SHAPE);

    public static readonly seconds = Object.freeze([7, 10, 13, 8]);

    public readonly steps = Object.freeze([
        create_step(() => this.go_behind(), () => this.pose_ball()),
        create_step(() => this.come_out(), () => this.pose_cube()),
        create_step(() => this.cross_open(), () => this.pose_open()),
        create_step(() => this.rest(), () => this.pose_end()),
    ]);

    private come_out(): void {
        const { world } = this;
        const { cube } = world;
        const size = CUBE_SIZE;
        const wait = this.start(true);

        world.send(cube, Math.max(wait + 0.5, this.screen.remaining), [
            create_wait(0, () => cube.stand_on(world.stones.ground(HIDDEN), size)),
            ...world.hops(cube, count_from(HIDDEN, STONE_LAST), { rests: true, size }),
            ...world.cube_into_glass(STONE_LAST),
        ]);
    }

    private cross_open(): void {
        const { world } = this;
        const wait = this.start(false);
        const ball = world.spare();
        this.ball = ball;

        world.send(ball, Math.max(wait, 1.4), [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private go_behind(): void {
        const { world } = this;
        const wait = this.start(true);
        const ball = world.spare();
        this.ball = ball;

        world.send(ball, wait + 0.5, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, HIDDEN)),
            create_wait(0, () => ball.hide()),
        ]);
    }

    private pose_ball(): void {
        this.world.stones.cross(count_from(0, STONE_POSED), TRAIL);
        this.ball.rest_on(this.world.stones.ground(STONE_POSED), BALL_SIZE);
    }

    private pose_cube(): void {
        const { cube, stones } = this.world;
        cube.rest([MEASURES.glass_center[0], 2.55, 0], CUBE_SIZE);
        this.world.break_glass(0.13);
        this.world.lamp = 0.35;
        stones.cross(count_from(0, STONE_LAST), TRAIL);
    }

    private pose_end(): void {
        this.screen.set(false);
        this.world.stones.cross(count_from(0, STONE_LAST), TRAIL);
        this.world.fill_glass(this.ball);
    }

    private pose_open(): void {
        this.screen.set(false);
        this.world.stones.cross(count_from(0, HIDDEN), TRAIL);
        this.ball.rest_on(this.world.stones.ground(HIDDEN), BALL_SIZE);
    }

    private rest(): void {
        const { ball, world } = this;
        const home = world.is_home(ball) ? ball.size > 0 : false;

        if (!home) this.cross_open();
    }

    private start(screened: boolean): number {
        const { world } = this;
        const wait = world.restart();
        world.stones.trail = TRAIL;
        this.screen.move(screened, screened ? world.clearing(this.screen) : 0);

        return wait;
    }

    public override get bounds(): readonly Bound[] {
        return [...bound_walls([this.screen]), ...bound_cube(this.world.cube, 1)];
    }

    public override get close_up(): CloseUp | null {
        const { cube, glass } = this.world;

        if (this.step !== 1) return null;
        if (glass.whole) return cube.spot[0] > 12 ? CLOSE_GLASS : null;

        return glass.clock < 1.4 ? CLOSE_GLASS : null;
    }

    public override get focus(): Vector {
        const seen = this.world.movers.find(({ size, spot }) => (size > 0 ? spot[0] > -4 : false));

        return seen?.spot ?? [SCREEN_SHAPE.x, SCREEN_SHAPE.height, SCREEN_SHAPE.z];
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get uniforms(): Uniforms {
        return describe_walls([this.screen]);
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.screen.advance(paced, this.world.pond, this.random);
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.screen.set(true);
        this.world.barriers = [this.screen];
        this.world.side = -1;
        stones.arrange(STONES);
        stones.finish();
    }
}

export const PREPROCESSOR: SceneSource = Object.freeze({
    kit: create_walls_cube_kit(1),
    scene: PreprocessorScene,
});
