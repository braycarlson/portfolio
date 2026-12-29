import { assert } from '@/assert';
import { bound_cube, type Bound } from '@/philosophy/engine/bounds';
import { BALL_SIZE, CUBE_SIZE, MEASURES } from '@/philosophy/engine/measures';
import { create_roll, create_throw, create_travel, type Leg } from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import cube_hit from '@/philosophy/engine/shaders/cube.hit.glsl?raw';
import cube_light from '@/philosophy/engine/shaders/cube.light.glsl?raw';
import walls_hit from '@/philosophy/engine/shaders/walls.hit.glsl?raw';
import walls_light from '@/philosophy/engine/shaders/walls.light.glsl?raw';
import { add, QUATERNION_STILL, type Vector } from '@/philosophy/engine/vector';
import { bound_walls, describe_walls, Wall } from '@/philosophy/engine/walls';
import air from './air.glsl?raw';
import grit_fragment from './grit.frag.glsl?raw';
import grit_vertex from './grit.vert.glsl?raw';
import light from './light.glsl?raw';
import { BrokenCube, PIECE_LISTS, PIECE_TOTALS, PIECES_NONE } from './pieces';
import pieces from './pieces.glsl?raw';
import props from './props.glsl?raw';
import type { CloseUp, Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';

const BEAM_FROM = -15;
const BEAM_HALF = 2;
const GRIT_SECONDS = 0.6;
const HOLE_CLOSE = 6;
const HOLE_NEAR = 1.5;
const HOLE_PACE = 0.4;
const JAM_ROOM = 0.1;
const JAM_SECONDS = 0.3;
const REACH = 0.05;
const RUN_SECONDS = 1.8;
const ROLL_SECONDS = 0.95;
const STEP_BALL = 1;
const STONE_AFTER = 4;
const STONE_BEFORE = 3;
const STONE_LAST = 13;
const TRAIL = 0.42;
const WALL_FAR = 10.25;
const WALL_HALF = MEASURES.glass_center[1];
const WALL_THICK = 0.26;
const WALL_TOP = 2 * WALL_HALF;
const WALL_FACE = -WALL_THICK - CUBE_SIZE;

const STONES = Object.freeze([...create_row(-7.7, 0, 4), ...create_row(2.6, 0, 10)]);

const HOLE_CENTER: Vector = Object.freeze([0, WALL_HALF, 0] as const);

const WALL_SHAPE = Object.freeze({
    height: WALL_HALF,
    hole: 1,
    length: WALL_HALF,
    thick: WALL_THICK,
    turned: false,
    z: 0,
});

const CLOSE_GATE: CloseUp = Object.freeze({
    about: HOLE_CENTER,
    path: [[20.4, 4.7, 0], [21.5, 0, -1.1], [21.5, 0, 1.1]] as const,
    wall: [
        [-WALL_THICK, 0.4, WALL_HALF],
        [-WALL_THICK, WALL_TOP, -WALL_HALF],
        [WALL_THICK, WALL_TOP, WALL_HALF],
        [2 * WALL_FACE, WALL_HALF, -CUBE_SIZE],
    ] as const,
    zoom_max: 1.2,
});

const CLOSE_GLASS: CloseUp = Object.freeze({
    about: [20.4, 4.2, 0] as const,
    path: [[20.4, 0, -2.9], [20.4, 0, 2.9], [20.4, 4.6, 0]] as const,
    wall: [],
    zoom_max: 1.6,
});

const FRAMING: Framing = Object.freeze({
    approach: STONES,
    landscape: { fov: 40, pitch: 6, target: [6, 1.5, 0], yaw: 61 } as const,
    path: [
        [20.4, 4.7, 0],
        [21.5, 0, -1.1],
        [21.5, 0, 1.1],
        [WALL_FAR - WALL_THICK, WALL_TOP, -WALL_HALF],
        [WALL_FAR - WALL_THICK, WALL_TOP, WALL_HALF],
    ] as const,
    portrait: { fov: 40, pitch: 17, target: [6, 1.5, 0], yaw: 64 } as const,
    wall: [
        [-WALL_THICK, 0, WALL_HALF],
        [-WALL_THICK, WALL_TOP, -WALL_HALF],
        [WALL_THICK, WALL_TOP, WALL_HALF],
    ] as const,
});

class AssertionsScene extends Scene {
    private ball = this.world.spare();
    private broken: BrokenCube | null = null;
    private readonly far = new Wall({ ...WALL_SHAPE, x: WALL_FAR });
    private held = false;
    private readonly near = new Wall({ ...WALL_SHAPE, x: 0 });
    private posed = false;
    private readonly random = create_random(9);

    public static readonly seconds = Object.freeze([6.5, 11, 9, 15, 8]);

    public readonly steps = Object.freeze([
        create_step(() => this.start(true, false), () => this.pose(true, false)),
        create_step(() => this.throw_ball(), () => this.pose_ball()),
        create_step(() => this.throw_cube(), () => this.pose_cube()),
        create_step(() => this.cross_open(), () => this.pose_open()),
        create_step(() => this.start(true, true), () => this.pose(true, true)),
    ]);

    private get beam(): Bound {
        const to = this.far.up ? WALL_FAR : 0;

        return {
            airy: true,
            index: 0,
            size: [(to - BEAM_FROM) / 2, WALL_HALF, BEAM_HALF],
            spot: [(to + BEAM_FROM) / 2, WALL_HALF, 0],
            turn: QUATERNION_STILL,
        };
    }

    private crash(): void {
        const { cube, pond } = this.world;
        this.broken = new BrokenCube(cube.spot);
        this.held = true;
        this.world.shake = 1;
        this.world.slam(0.9, 0.16);
        pond.cues.add('jam', cube.spot, 1);

        for (const z of [-1.2, 0, 1.2]) pond.ripple(-0.6, z, 0.45, 0.05);
    }

    private cross_open(): void {
        const { world } = this;
        const wait = this.start(false, false);
        const { cube } = world;
        const size = CUBE_SIZE;
        const clearance = WALL_HALF - MEASURES.stone_top - size;
        world.stones.trail = TRAIL;

        world.send(cube, wait + 0.3, [
            ...world.enter(cube, 0, size),
            ...world.hops(cube, count_from(0, STONE_BEFORE), { size }),
            ...world.hop(cube, STONE_BEFORE, STONE_AFTER, { clearance, size, turns: 2 }),
            ...world.hops(cube, count_from(STONE_AFTER, STONE_LAST), { size }),
            ...world.cube_into_glass(STONE_LAST),
        ]);
    }

    private fall(): readonly Leg[] {
        const { world } = this;
        const { cube } = world;
        const [, y, z] = cube.spot;
        assert(cube.size > 0, 'the size of the cube is not positive');

        const to = [WALL_FACE - JAM_ROOM, Math.min(y, 0.3), z] as const;

        return [create_throw({ from: cube.spot, to, top: y }), world.sink(cube)];
    }

    private let_go(): void {
        if (!this.broken) return;

        this.broken.drop();

        if (this.held) this.world.cube.follow(this.fall());

        this.held = false;
    }

    private pose(near: boolean, far: boolean): void {
        this.near.set(near);
        this.far.set(far);
        this.posed = true;
    }

    private pose_ball(): void {
        this.pose(true, false);
        this.ball.rest(HOLE_CENTER, BALL_SIZE);
    }

    private pose_cube(): void {
        this.pose(true, false);
        this.world.cube.rest([WALL_FACE, WALL_HALF, 0], CUBE_SIZE);
        this.crash();

        for (let index = 0; index < 22; index += 1) this.advance(0.01, 0);

        this.world.shake = 0;
    }

    private pose_open(): void {
        const { cube, stones } = this.world;
        this.pose(false, false);
        cube.rest([MEASURES.glass_center[0], 2.55, 0], CUBE_SIZE);
        this.world.break_glass(0.13);
        this.world.lamp = 0.35;
        stones.cross(count_from(STONE_AFTER, STONE_LAST), TRAIL);
    }

    private roll_out(): readonly Leg[] {
        const { ball, world } = this;
        const [x, y, z] = ball.spot;
        const side = Math.sign(x || -1);
        const edge = [side * (WALL_THICK + 0.5), y - 0.14, z] as const;
        const water = [side * (WALL_THICK + BALL_SIZE + 0.15), Math.min(y, 0.1), z] as const;
        const beside = side > 0 ? STONE_AFTER : STONE_BEFORE;

        const drop = create_throw({ from: edge, to: water, top: edge[1] }, () => {
            world.stones.strike(beside, [-0.45 * side, 0], [side * 2, -4, 0]);
        });

        const pace = (water[0] - edge[0]) / drop.seconds;

        return [
            create_travel(0.4, { into: [pace, -0.6, 0], to: edge }),
            drop,
            world.sink(ball),
        ];
    }

    private start(near: boolean, far: boolean): number {
        const { ball, held, world } = this;
        const { cube } = world;
        const hangs = ball.size > 0 ? ball.ground === null && !ball.busy : false;
        const leaving = world.restart([...held ? [cube] : [], ...hangs ? [ball] : []]);
        const freed = held ? JAM_SECONDS : world.clearing(this.near);

        if (hangs) ball.follow(this.roll_out());

        this.let_go();
        this.near.move(near, hangs ? ROLL_SECONDS : freed);
        this.far.move(far, world.clearing(this.far));

        const kept = Math.max(hangs ? ball.remaining : 0, held ? cube.remaining : 0);
        const wait = Math.max(leaving, kept - 1, this.near.remaining - RUN_SECONDS);
        assert(wait >= 0, 'the wait time is negative');

        return wait;
    }

    private throw_ball(): void {
        const { world } = this;
        const wait = this.start(true, false);
        const ball = world.spare();
        const clearance = WALL_HALF - MEASURES.stone_top - BALL_SIZE;
        this.ball = ball;
        world.stones.trail = TRAIL;

        world.send(ball, wait, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, STONE_BEFORE)),
            ...world.hop(ball, STONE_BEFORE, STONE_AFTER, { clearance, slow: true, steady: true }),
            ...world.hops(ball, count_from(STONE_AFTER, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private throw_cube(): void {
        const { world } = this;
        const wait = this.start(true, false);
        const { cube } = world;
        const size = CUBE_SIZE;
        const from = add(world.standing(STONE_BEFORE, size), [REACH, 0, 0]);
        const to = [WALL_FACE, WALL_HALF, 0] as const;
        const top = WALL_HALF + 0.001;
        const jump = create_throw({ from, to, top, turns: 1 }, () => this.crash());
        const speed = (to[0] - from[0]) / jump.seconds;

        world.send(cube, wait, [
            ...world.enter(cube, 0, size),
            ...world.hops(cube, count_from(0, STONE_BEFORE), { size }),
            create_roll(0.15, [REACH, 0], [speed, 0]),
            jump,
        ]);
    }

    public override get bounds(): readonly Bound[] {
        const walls = bound_walls([this.near, this.far]);
        const cube = this.broken?.bound(2) ?? bound_cube(this.world.cube, 2);

        return walls.length > 0 ? [...walls, ...cube, this.beam] : cube;
    }

    public override get close_up(): CloseUp | null {
        const { ball, posed } = this;
        const { cube, glass } = this.world;
        const near = ball.size > 0 ? Math.abs(ball.spot[0]) < HOLE_CLOSE : false;

        if (this.step === STEP_BALL) return posed || near ? CLOSE_GATE : null;
        if (this.step === 2) return this.held ? CLOSE_GATE : null;
        if (this.step !== 3) return null;
        if (glass.whole) return cube.spot[0] > 8 ? CLOSE_GLASS : null;

        return glass.clock < 1.4 ? CLOSE_GLASS : null;
    }

    public override get focus(): Vector {
        const seen = this.world.movers.find(({ size, spot }) => (size > 0 ? spot[0] > -4 : false));

        return seen?.spot ?? HOLE_CENTER;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get sparks(): Uniforms | null {
        if (!this.broken) return null;

        const { clock, from } = this.broken;

        return clock < GRIT_SECONDS ? { u_clock: clock, u_from: from } : null;
    }

    public override get uniforms(): Uniforms {
        return {
            ...describe_walls([this.near, this.far]),
            ...this.broken?.uniforms ?? PIECES_NONE,
        };
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { ball, broken, world } = this;
        this.near.advance(paced, world.pond, this.random);
        this.far.advance(paced, world.pond, this.random);

        const slows = this.step === STEP_BALL ? ball.leg?.slow : false;

        if (slows) {
            if (Math.abs(ball.spot[0]) < HOLE_NEAR) world.slow(HOLE_PACE);
        }

        if (!broken) return;

        broken.advance(paced, world.pond);

        if (this.held) world.cube.spot = add(broken.from, [broken.jam, 0, 0]);
        if (broken.gone) this.broken = null;
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.broken = null;
        this.far.set(false);
        this.held = false;
        this.near.set(false);
        this.posed = false;
        this.world.barriers = [this.near, this.far];
        this.world.glows_from = STONE_AFTER;
        stones.arrange(STONES);
        stones.finish();
    }
}

export const ASSERTIONS: SceneSource = Object.freeze({
    kit: Object.freeze({
        air,
        constants: { ...PIECE_TOTALS, cube_half: CUBE_SIZE, wall_total: 2 },
        light: [walls_light, cube_light, light].join('\n'),
        props: [PIECE_LISTS, walls_hit, cube_hit, pieces, props].join('\n'),
        sparks: { fragment: grit_fragment, total: 320, vertex: grit_vertex },
    }),
    scene: AssertionsScene,
});
