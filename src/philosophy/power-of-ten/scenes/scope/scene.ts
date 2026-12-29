import { assert } from '@/assert';
import { create_walls_kit } from '@/philosophy/engine/kits';
import { BALL_SIZE } from '@/philosophy/engine/measures';
import {
    add_seconds,
    create_roll,
    create_throw,
    find_top,
    type Leg,
    type Mover,
} from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { add, at, normalize, scale, subtract, type Vector } from '@/philosophy/engine/vector';
import { bound_walls, describe_walls, Wall } from '@/philosophy/engine/walls';
import { BEAT_SECONDS, HOP_IN_TIME, LEAP_IN_TIME } from '@/philosophy/engine/world';
import type { Bound } from '@/philosophy/engine/bounds';
import type { Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';
import type { StonePlace } from '@/philosophy/engine/stones';

const BUMP_SECONDS = 1.25 * BEAT_SECONDS;
const MIDDLE = 7;
const MOVE_SECONDS = 1.8;
const PASS_SECONDS = 6.5 * BEAT_SECONDS;
const PASSING = Object.freeze([4, 12]);
const REACH = 0.15;
const ROOM_HALF = 1.5;
const ROOM_THICK = 0.14;
const TOUCH_SECONDS = 0.09;
const TRAIL = 0.3;

const PATH = create_row(-7.6, 0, 16);
const STONE_LAST = PATH.length - 1;
const STONE_OWN = PATH.length;

const ROOM: StonePlace = Object.freeze({ x: 6, z: -4.6 });
const DOOR = 8;
const FOLLOW_SECONDS = 0.3;
const NEAR_SECONDS = 2;
const KNOCK: Vector = Object.freeze(normalize([1.1, 0, 1.9]));
const OPEN_SECONDS = 1.7;
const SETTLE_SECONDS = 0.7;
const SINK_SECONDS = 0.9;
const WALL_SECONDS = 0.4;

const TOUCH: Vector = Object.freeze(scale(normalize([-0.55, 0.74, -0.38]), 2 * BALL_SIZE));

const PAST_MIDDLE = at(PATH, MIDDLE).x + 0.05;
const PAST_TOUCH = at(PATH, MIDDLE).x + TOUCH[0] + 0.05;

interface Start {
    readonly arrived: number;
    readonly wait: number;
}

interface Passing {
    readonly ball: Mover;
    readonly needs_middle: boolean;
    readonly past: number;
    readonly seconds: number;
}

const FRAMING: Framing = Object.freeze({
    approach: PATH,
    landscape: { fov: 38, pitch: 17, target: [8, 1, -1], yaw: 44 } as const,
    path: [[20.4, 4.6, 0], [21.5, 0, 1.1]] as const,
    portrait: { fov: 40, pitch: 24, target: [8, 1, -1], yaw: 50 } as const,
    wall: [[-2.4, 0, 0.6], [3.4, 1.5, -6.4], [7.8, 1.5, -6.4], [4.3, 3.6, 0]] as const,
});

function create_room(): readonly Wall[] {
    const { x, z } = ROOM;
    const shape = { height: 0.7, hole: 0, thick: ROOM_THICK };
    const across = { ...shape, length: ROOM_HALF + ROOM_THICK, turned: true, x };
    const along = { ...shape, length: ROOM_HALF - ROOM_THICK, turned: false, z };

    return [
        new Wall({ ...across, z: z + ROOM_HALF }),
        new Wall({ ...across, z: z - ROOM_HALF }),
        new Wall({ ...along, x: x - ROOM_HALF }),
        new Wall({ ...along, x: x + ROOM_HALF }),
    ];
}

class ScopeScene extends Scene {
    private aside = false;
    private kept = this.world.spare();
    private passing: readonly Passing[] = [];
    private raising: readonly Wall[] = [];
    private raising_seconds = 0;
    private readonly random = create_random(9);
    private readonly walls = create_room();

    public static readonly seconds = Object.freeze([12, 10, 14, 11]);

    public readonly steps = Object.freeze([
        create_step(() => this.leap_over(), () => this.pose_passing()),
        create_step(() => this.bump(), () => this.pose_bump()),
        create_step(() => this.give_room(), () => this.pose_room()),
        create_step(() => this.let_out(), () => this.pose_room()),
    ]);

    private get rides(): boolean {
        const { kept, world } = this;

        return kept.size > 0 ? kept.goal === world.stones.ground(STONE_OWN) : false;
    }

    private arrange(aside: boolean, delay = 0): void {
        assert(delay >= 0, 'the delay is negative');

        const { stones } = this.world;
        const middle = at(PATH, MIDDLE);
        const late = delay + (aside ? MOVE_SECONDS - SINK_SECONDS : 0);
        this.aside = aside;
        stones.send(STONE_OWN, aside ? ROOM : middle, { delay, seconds: MOVE_SECONDS });
        stones.send(MIDDLE, aside ? middle : null, { delay: late, seconds: SINK_SECONDS });
    }

    private bump(): void {
        const { arrived, wait } = this.start(false);
        const { kept, world } = this;
        const ball = world.spare();
        const edge = add(world.standing(MIDDLE - 2, BALL_SIZE), [REACH, 0, 0]);
        const touch = add(world.standing(STONE_OWN, BALL_SIZE), TOUCH);
        const top = find_top(edge, touch, BUMP_SECONDS - TOUCH_SECONDS);

        const swing = create_throw(
            { aim: { beside: TOUCH, mover: kept }, from: edge, to: touch, top },
            () => this.knock(kept),
        );

        const landing = add(world.standing(MIDDLE + 2, BALL_SIZE), [-REACH, 0, 0]);
        const away = find_top(touch, landing, BUMP_SECONDS);
        const ground = world.stones.ground(MIDDLE + 2);
        const pace = scale(subtract(touch, edge), 1 / swing.seconds);

        const leaves = Math.max(wait, arrived - NEAR_SECONDS);

        this.pass(ball, leaves, { needs_middle: false, past: PAST_TOUCH }, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, MIDDLE - 2), HOP_IN_TIME),
            create_roll(TOUCH_SECONDS, [REACH, 0], [pace[0], pace[2]]),
            swing,
            create_throw(
                { from: touch, ground, offset: [-REACH, 0], to: landing, top: away },
                () => world.land(MIDDLE + 2, ball),
            ),
            ...world.hops(ball, count_from(MIDDLE + 2, STONE_LAST), HOP_IN_TIME),
            ...world.into_glass(STONE_LAST, LEAP_IN_TIME),
        ]);
    }

    private find_finishing(aside: boolean): readonly Mover[] {
        const stays = aside ? this.aside : false;
        const finishing = this.passing
            .filter(({ ball }) => (ball === this.kept ? !this.rides : true))
            .filter(({ ball, needs_middle, past }) => {
                return needs_middle && stays ? true : ball.spot[0] > past;
            })
            .map(({ ball }) => ball)
            .filter(({ busy, size }) => (busy ? size > 0 : false));
        assert(new Set(finishing).size === finishing.length, 'a ball is in the list twice');

        return finishing;
    }

    private give_room(): void {
        const { arrived, wait } = this.start(true);
        const leaves = Math.max(wait, arrived) + 1.4;

        this.raise(this.walls, arrived);
        this.send_past(leaves, false);
        this.send_past(leaves + PASS_SECONDS, false);
    }

    private knock(kept: Mover): void {
        assert(kept.size > 0, 'the size of the ball is not positive');

        const { world } = this;
        const from = kept.standing;
        const edge = scale(KNOCK, 0.46);
        const speed = scale(KNOCK, 4.2);
        const to = add([from[0], 0.1, from[2]], scale(KNOCK, 2.15));
        kept.ground?.strike([-0.2, -0.2], [2.4, -5, 2.4]);
        world.pond.cues.add('ball', kept.spot, 1);
        world.shake = 0.2;

        kept.follow([
            create_roll(0.17, [edge[0], edge[2]], [speed[0], speed[2]]),
            create_throw({ from: add(from, edge), to, top: from[1] + 0.03 }),
            world.sink(kept),
        ]);
    }

    private leap_over(): void {
        const { arrived, wait } = this.start(false);
        const leaves = Math.max(wait, arrived - NEAR_SECONDS) + 0.4;
        this.send_past(leaves, true);
        this.send_past(leaves + PASS_SECONDS, true);
    }

    private let_out(): void {
        const { arrived, wait } = this.start(true);
        const { kept, world } = this;
        const [front, ...others] = this.walls;
        const ready = Math.max(wait, arrived);
        assert(front !== undefined, 'the front wall is missing');

        this.raise(others, arrived);
        front.move(false, ready);

        const legs = [
            ...world.hop(kept, STONE_OWN, DOOR, { clearance: 1.3, rests: true }),
            ...world.hops(kept, count_from(DOOR, STONE_LAST), HOP_IN_TIME),
            ...world.into_glass(STONE_LAST, LEAP_IN_TIME),
        ];

        const ahead = Math.max(0, ...this.passing.map(({ ball }) => ball.remaining));
        const leaves = Math.max(ready + OPEN_SECONDS, ahead - add_seconds(legs) + FOLLOW_SECONDS);

        this.pass(kept, leaves, { needs_middle: false, past: -Infinity }, legs);
    }

    private pass(
        ball: Mover,
        delay: number,
        route: Pick<Passing, 'needs_middle' | 'past'>,
        legs: readonly Leg[],
    ): void {
        assert(ball.size >= 0, 'the size of the ball is negative');
        assert(delay >= 0, 'the delay is negative');
        assert(!Number.isNaN(route.past), 'the end position of the route is not a number');
        assert(legs.length > 0, 'the list of legs is empty');

        this.passing = [...this.passing, { ball, ...route, seconds: add_seconds(legs) }];
        this.world.send_in_time(ball, delay, legs);
    }

    private pose_bump(): void {
        const { kept, world } = this;
        world.stones.cross([...count_from(0, MIDDLE - 2), MIDDLE + 2], TRAIL);
        world.dunk(kept, at(PATH, MIDDLE).x + 1.1, 1.9);
        world.spare().rest_on(world.stones.ground(MIDDLE + 2), BALL_SIZE);
    }

    private pose_passing(): void {
        const { world } = this;
        const before = count_from(0, MIDDLE - 2);
        const after = count_from(MIDDLE + 2, STONE_LAST);
        world.stones.cross([...before, ...after], TRAIL);

        for (const index of PASSING) {
            world.spare().rest_on(world.stones.ground(index), BALL_SIZE);
        }
    }

    private pose_room(): void {
        this.arrange(true);
        this.world.stones.finish();
        this.settle();

        for (const wall of this.walls) wall.set(true);
    }

    private raise(walls: readonly Wall[], arrived: number): void {
        assert(walls.length > 0, 'the list of walls is empty');
        assert(arrived >= 0, 'the arrival time is negative');

        this.raising = walls;
        this.raising_seconds = Math.max(0, arrived - WALL_SECONDS);
    }

    private send_past(wait: number, over: boolean): void {
        assert(wait >= 0, 'the wait time is negative');

        const { world } = this;
        const ball = world.spare();
        const leap = world.hop(ball, MIDDLE - 2, MIDDLE + 2, LEAP_IN_TIME);
        const before = count_from(0, over ? MIDDLE - 2 : MIDDLE);
        const after = count_from(over ? MIDDLE + 2 : MIDDLE, STONE_LAST);

        const past = over ? -Infinity : PAST_MIDDLE;

        this.pass(ball, wait, { needs_middle: !over, past }, [
            ...world.enter(ball, 0),
            ...world.hops(ball, before, HOP_IN_TIME),
            ...over ? leap : [],
            ...world.hops(ball, after, HOP_IN_TIME),
            ...world.into_glass(STONE_LAST, LEAP_IN_TIME),
        ]);
    }

    private settle(): void {
        const { kept, world } = this;
        kept.rest_on(world.stones.ground(STONE_OWN), BALL_SIZE);
    }

    private start(aside: boolean): Start {
        const { world } = this;
        const rests = this.rides;
        const moves = this.aside !== aside;
        const finishing = this.find_finishing(aside);

        this.raising = [];

        if (rests) this.kept.halt();

        const left = world.restart(rests ? [this.kept] : [], finishing);
        this.passing = this.passing.filter(({ ball }) => finishing.includes(ball));

        const gaps = this.passing.map(({ ball, seconds }) => {
            return PASS_SECONDS - Math.max(0, seconds - ball.remaining);
        });

        const wait = Math.max(left, ...gaps);
        assert(wait >= 0, 'the wait time is negative');

        const lowers = rests ? moves : true;

        if (lowers) {
            for (const wall of this.walls) wall.move(false);
        }

        const lowering = lowers ? Math.max(...this.walls.map(({ remaining }) => remaining)) : 0;
        const moving = moves ? MOVE_SECONDS : world.stones.remaining;
        const still = lowering + moving;
        world.stones.trail = TRAIL;

        if (moves) this.arrange(aside, lowering);
        if (rests) return { arrived: still, wait };

        const kept = world.spare();
        const arrive = world.surface(kept, STONE_OWN);
        const appears = Math.max(wait, still);
        this.kept = kept;
        world.send(kept, appears, arrive);

        const arrived = appears + add_seconds(arrive) + SETTLE_SECONDS;
        assert(arrived > appears, 'the ball does not arrive after it appears');

        return { arrived, wait };
    }

    public override get bounds(): readonly Bound[] {
        return bound_walls(this.walls);
    }

    public override get focus(): Vector {
        const { balls } = this.world;
        const passing = balls.find((ball) => (ball === this.kept ? false : ball.size > 0));

        return passing?.spot ?? this.kept.spot;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get over(): boolean {
        return this.step < this.steps.length - 1 ? true : super.over;
    }

    public override get uniforms(): Uniforms {
        return describe_walls(this.walls);
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        for (const wall of this.walls) wall.advance(paced, this.world.pond, this.random);

        if (this.raising.length === 0) return;

        this.raising_seconds -= paced;

        if (this.raising_seconds > 0) return;

        for (const wall of this.raising) wall.move(true, this.world.clearing(wall));

        this.raising = [];
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.kept = this.world.spare();
        this.passing = [];
        this.raising = [];
        this.world.barriers = this.walls;
        stones.arrange(PATH);
        this.arrange(false);
        this.settle();

        for (const wall of this.walls) wall.set(false);

        stones.finish();
    }
}

export const SCOPE: SceneSource = Object.freeze({ kit: create_walls_kit(4), scene: ScopeScene });
