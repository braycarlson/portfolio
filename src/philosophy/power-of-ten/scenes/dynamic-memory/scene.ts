import { assert } from '@/assert';
import { BALL_SIZE } from '@/philosophy/engine/measures';
import { create_wait, type Mover } from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_random } from '@/philosophy/engine/random';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { distance, type Vector } from '@/philosophy/engine/vector';
import { BEAT_SECONDS, HOP_IN_TIME, LEAP_IN_TIME } from '@/philosophy/engine/world';
import { Raft, RAFT } from './raft';
import raft_props from './raft.glsl?raw';
import type { Bound } from '@/philosophy/engine/bounds';
import type { Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';

const ARRIVE_SECONDS = 3.5 * BEAT_SECONDS;
const CROWD = 8;
const HURRY_SECONDS = 2.5 * BEAT_SECONDS;
const LEAP_RISE = 0.24;
const RISE_SECONDS = 0.4;
const SEATS = 6;
const SEAT_REACH = 0.05;
const SEAT_SPREAD = 0.35;
const TRAIL = 0.3;

const BEFORE = create_row(-7.6, 0, 8);
const AFTER = create_row(14.5, 0, 3);
const SHORE = BEFORE.length - 1;
const STONE_LAST = BEFORE.length + AFTER.length - 1;

const FRAMING: Framing = Object.freeze({
    approach: BEFORE,
    landscape: { fov: 36, pitch: 19, target: [9, 0.8, 0], yaw: 32 } as const,
    path: [[21.5, 0, 1.1], [20.4, 4.4, 0], [5, 0, 3]] as const,
    portrait: { fov: 40, pitch: 27, target: [9, 0.8, 0], yaw: 48 } as const,
    wall: [[-0.6, 0, 0.6], [6, 3.6, -2.4]] as const,
});

interface Start {
    readonly aboard: number;
    readonly wait: number;
}

class DynamicMemoryScene extends Scene {
    private readonly raft = new Raft();
    private raising: boolean | null = null;
    private readonly random = create_random(9);

    public static readonly seconds = Object.freeze([15, 9, 17, 11]);

    public readonly steps = Object.freeze([
        create_step(() => this.board(), () => this.pose(false, CROWD - 1)),
        create_step(() => this.overload(), () => this.pose_sunk()),
        create_step(() => this.seat(), () => this.pose(true, SEATS)),
        create_step(() => this.rest(), () => this.pose(true, SEATS)),
    ]);

    private arrive(wait: number, seat: number | null): Mover {
        assert(wait >= 0, 'the wait time is negative');
        assert(seat === null || seat < CROWD, 'the seat index is out of range');

        const { world } = this;
        const ball = world.spare();

        world.send_in_time(ball, wait, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, SHORE), HOP_IN_TIME),
            create_wait(0, () => {
                if (seat !== null) this.jump_aboard(ball, seat, false);
            }),
        ]);

        return ball;
    }

    private board(): void {
        const { wait } = this.start(false, 0);

        for (const seat of count_from(0, CROWD - 2)) {
            this.arrive(wait + ARRIVE_SECONDS * seat, seat);
        }
    }

    private jump_aboard(ball: Mover, seat: number, rests: boolean): void {
        assert(ball.size > 0, 'the size of the ball is not positive');
        assert(seat < CROWD, 'the seat index is out of range');
        assert(typeof rests === 'boolean', 'the rests flag is not a boolean');

        const { raft, world } = this;
        const to = raft.target(seat);
        const clearance = LEAP_RISE * distance(ball.spot, to);
        const reach = rests ? -SEAT_REACH : SEAT_REACH;
        const own = { ground: raft.seat(seat), in_time: true, reach, spread: SEAT_SPREAD };

        ball.append(world.leap(ball, { ...own, clearance, rests, to }, () => {
            raft.take(ball, seat);

            if (raft.crew.length === CROWD) raft.sink();
        }));
    }

    private make_room(next: Mover): void {
        assert(next.size > 0, 'the size of the ball is not positive');

        const { raft, world } = this;
        const ball = raft.release(0);
        const first = SHORE + 1;
        const to = world.standing(first, BALL_SIZE);
        const clearance = LEAP_RISE * distance(ball.spot, to) + 0.4;
        const ground = world.stones.ground(first);

        ball.follow([
            ...world.leap(ball, { clearance, ground, in_time: true, to }, () => {
                world.land(first, ball);
            }),
            ...world.hops(ball, count_from(first, STONE_LAST), HOP_IN_TIME),
            ...world.into_glass(STONE_LAST, LEAP_IN_TIME),
        ]);

        next.append([create_wait(1.5 * BEAT_SECONDS, () => this.jump_aboard(next, 0, true))]);
    }

    private overload(): void {
        const { aboard, wait } = this.start(false, CROWD - 1);

        for (const seat of count_from(aboard, CROWD - 1)) {
            this.arrive(wait + HURRY_SECONDS * (seat - aboard), seat);
        }
    }

    private pose(seated: boolean, riders: number): void {
        assert(riders <= CROWD, 'the number of riders exceeds the capacity');

        const { raft, world } = this;
        raft.drop();
        raft.raise(seated);

        for (const seat of count_from(0, riders - 1)) {
            const ball = world.spare();
            ball.rest_on(raft.seat(seat), BALL_SIZE);
            raft.take(ball, seat);
        }

        raft.settle();
        world.stones.cross(count_from(0, SHORE), TRAIL);

        if (seated) world.spare().rest_on(world.stones.ground(SHORE), BALL_SIZE);
    }

    private pose_sunk(): void {
        const { raft, random, world } = this;
        this.pose(false, CROWD);
        raft.sink();

        for (let index = 0; index < 60; index += 1) raft.advance(0.02, world.pond, random);
    }

    private rest(): void {
        const { raft, world } = this;
        const seated = raft.afloat ? raft.has_seats : false;

        if (!seated) {
            this.seat();

            return;
        }

        if (world.balls.some(({ busy }) => busy)) return;

        const next = this.arrive(0.6, null);
        next.append([create_wait(3 * BEAT_SECONDS, () => this.make_room(next))]);
    }

    private seat(): void {
        const { wait } = this.start(true, 0);

        for (const seat of count_from(0, SEATS - 1)) this.arrive(wait + HURRY_SECONDS * seat, seat);

        const next = this.arrive(wait + HURRY_SECONDS * SEATS, null);
        next.append([create_wait(4 * BEAT_SECONDS, () => this.make_room(next))]);
    }

    private start(seated: boolean, aboard_max: number): Start {
        assert(aboard_max < CROWD, 'the number of riders is not less than the capacity');

        const { raft, world } = this;
        const { crew } = raft;
        const flying = world.balls.filter(({ ground }) => ground === null);
        const boarding = flying.filter(({ goal, size }) => (size > 0 ? raft.carries(goal) : false));
        const aboard = crew.length + boarding.length;
        const same = raft.has_seats === seated ? raft.afloat : false;
        const stays = aboard <= aboard_max ? same : false;

        for (const ball of boarding) ball.drop();

        const leaving = world.restart([...crew, ...boarding]);
        world.stones.trail = TRAIL;

        if (stays) return { aboard, wait: leaving + 0.3 };

        raft.sink();
        this.raising = seated;

        return { aboard: 0, wait: Math.max(leaving, raft.sink_seconds + RISE_SECONDS) };
    }

    public override get bounds(): readonly Bound[] {
        return this.raft.bounds;
    }

    public override get focus(): Vector {
        return [RAFT.raft_half[0] + 6, BALL_SIZE, 0];
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get over(): boolean {
        const { raft } = this;
        const rests = raft.afloat || raft.is_down;

        return rests && super.over;
    }

    public override get uniforms(): Uniforms {
        return this.raft.uniforms;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.raft.advance(paced, this.world.pond, this.random);

        if (this.raising === null) return;
        if (!this.raft.is_down) return;
        if (this.world.clearing(this.raft) > 0) return;

        this.raft.raise(this.raising);
        this.raising = null;
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.raft.drop();
        this.raft.raise(false);
        this.raft.settle();
        this.raising = null;
        this.world.barriers = [this.raft];
        stones.arrange([...BEFORE, ...AFTER]);
        stones.finish();
    }
}

export const DYNAMIC_MEMORY: SceneSource = Object.freeze({
    kit: Object.freeze({ constants: RAFT, props: raft_props }),
    scene: DynamicMemoryScene,
});
