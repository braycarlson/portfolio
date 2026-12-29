import { assert } from '@/assert';
import { KIT_PLAIN } from '@/philosophy/engine/kit';
import { BALL_SIZE, MEASURES } from '@/philosophy/engine/measures';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { SUNK_SECONDS } from '@/philosophy/engine/world';
import type { Framing } from '@/philosophy/engine/framing';
import type { Leg } from '@/philosophy/engine/mover';
import type { StonePlace } from '@/philosophy/engine/stones';

const LEAPS_BEFORE_MISS = 3;
const LEAPS_POSED = 7;
const LEAP_RISE = 0.25;
const LEAP_SECONDS_MIN = 2;
const MISS: Vector = Object.freeze([10.1, 0.2, 1.1] as const);
const MOVE_SECONDS = 1.8;
const STONE_POSED = 6;
const TOUR = Object.freeze([0, 8, 1, 10, 4, 6, 2, 9, 3, 11, 5, 7]);
const TRAIL = 0.42;

const ROW = create_row(-0.8, 0, 12);
const STONE_LAST = ROW.length - 1;

const SCATTER: readonly StonePlace[] = Object.freeze([
    { x: 0.4, yaw: 0.2, z: 0.6 },
    { x: 3.4, yaw: -0.4, z: -4.4 },
    { x: 4.2, yaw: 0.5, z: 4.6 },
    { x: 6.4, yaw: -0.2, z: -1.0 },
    { x: 7.2, yaw: 0.3, z: 5.8 },
    { x: 8.6, yaw: 0.7, z: -5.6 },
    { x: 11.4, yaw: -0.5, z: 5.0 },
    { x: 12.6, yaw: 0.1, z: -2.8 },
    { x: 14.6, yaw: 0.4, z: 3.2 },
    { x: 13.8, yaw: -0.3, z: -6.0 },
    { x: 17.0, yaw: 0.6, z: -3.2 },
    { x: 17.2, yaw: -0.1, z: 1.4 },
]);

const FRAMING: Framing = Object.freeze({
    landscape: { fov: 34, pitch: 24, target: [9.5, 0.6, 0], yaw: 16 } as const,
    path: [
        [-1.6, 0, 0.8],
        [-1.3, 1, -0.8],
        [2.9, 1, -5.2],
        [4.2, 0, 5.4],
        [11.4, 0, 5.8],
        [21.7, 0, 1.2],
        [8.6, 2, -6.2],
        [13.8, 2, -6.6],
        [20.4, 4.2, 0],
    ] as const,
    portrait: { fov: 40, pitch: 34, target: [9.5, 0.6, 0], yaw: 60 } as const,
    wall: [],
});

class ControlFlowScene extends Scene {
    private ball = this.world.spare();
    private leaping = false;
    private placed = ROW;

    public static readonly seconds = Object.freeze([9, 15, 8, 10]);

    public readonly steps = Object.freeze([
        create_step(() => this.walk(), () => this.pose_row()),
        create_step(() => this.leap_about(), () => this.pose_jumps()),
        create_step(() => this.miss(), () => this.pose_miss()),
        create_step(() => this.walk(), () => this.pose_end()),
    ]);

    private arrange(places: readonly StonePlace[]): number {
        assert(places.length === ROW.length, 'the number of stones is incorrect');

        const { world } = this;
        const leaving = world.restart();
        const delay = leaving > 0 ? leaving + SUNK_SECONDS : 0;
        const same = places === this.placed;
        const wait = delay + (same ? world.stones.remaining : MOVE_SECONDS + 0.5);
        assert(wait >= 0, 'the wait time is negative');

        this.leaping = false;
        this.placed = places;
        world.stones.arrange(places, { delay, seconds: MOVE_SECONDS, stagger: 0.04 });

        return wait;
    }

    private leap(from: number, to: number): readonly Leg[] {
        assert(from !== to, 'the start and the goal are the same stone');
        assert(Math.max(from, to) <= STONE_LAST, 'the stone index is out of range');

        const { ball, world } = this;
        const far = distance(world.standing(from, BALL_SIZE), world.standing(to, BALL_SIZE));

        return world.hop(ball, from, to, { clearance: LEAP_RISE * far });
    }

    private leap_about(): void {
        this.leap_from(this.arrange(SCATTER), TOUR.length);
        this.leaping = true;
    }

    private leap_from(wait: number, total: number): void {
        assert(wait >= 0, 'the wait time is negative');
        assert(total > 0, 'the number of leaps is not positive');

        const { world } = this;
        const ball = world.spare();
        this.ball = ball;
        world.stones.trail = TRAIL;
        world.send(ball, wait, [...world.surface(ball, at(TOUR, 0)), ...this.tour(total)]);
    }

    private miss(): void {
        const { world } = this;
        const seen = this.ball.size > 0;
        const continues = this.leaping ? seen : false;

        if (continues) {
            this.ball.halt();
        } else {
            this.leap_from(this.arrange(SCATTER), LEAPS_BEFORE_MISS);
        }

        this.leaping = false;

        const { ball } = this;
        const last = continues ? world.stones.find(ball.goal) : at(TOUR, LEAPS_BEFORE_MISS);
        assert(last !== null, 'the last stone is null');

        const clearance = LEAP_RISE * distance(world.standing(last, BALL_SIZE), MISS);
        ball.append(world.dive(ball, last, MISS, { clearance }));
    }

    private pose_end(): void {
        this.world.stones.cross(count_from(0, STONE_LAST), TRAIL);
        this.world.fill_glass(this.ball);
    }

    private pose_jumps(): void {
        const { stones } = this.world;
        this.placed = SCATTER;
        stones.arrange(SCATTER);
        stones.cross(TOUR.slice(0, LEAPS_POSED + 1), TRAIL);
        this.ball.rest([12.8, 3.6, 0.4], BALL_SIZE);
    }

    private pose_miss(): void {
        this.pose_jumps();
        this.world.dunk(this.ball, MISS[0], MISS[2]);
    }

    private pose_row(): void {
        this.world.stones.cross(count_from(0, STONE_POSED), TRAIL);
        this.ball.rest_on(this.world.stones.ground(STONE_POSED), BALL_SIZE);
    }

    private tour(total: number): readonly Leg[] {
        assert(total > 0, 'the number of leaps is not positive');
        assert(total <= TOUR.length, 'the number of leaps exceeds the length of the tour');

        return count_from(0, total - 1).flatMap((index) => {
            return this.leap(at(TOUR, index), at(TOUR, (index + 1) % TOUR.length));
        });
    }

    private walk(): void {
        const { world } = this;
        const wait = this.arrange(ROW);
        const ball = world.spare();
        this.ball = ball;
        world.stones.trail = TRAIL;

        world.send(ball, wait + 0.4, [
            ...world.surface(ball, 0),
            ...world.hops(ball, count_from(0, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    public override get focus(): Vector {
        return this.ball.size > 0 ? this.ball.spot : MEASURES.glass_center;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get over(): boolean {
        return this.leaping ? true : super.over;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (!this.leaping) return;
        if (this.ball.remaining > LEAP_SECONDS_MIN) return;

        this.ball.append(this.tour(TOUR.length));
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.leaping = false;
        this.placed = ROW;
        stones.arrange(ROW);
        stones.finish();
    }
}

export const CONTROL_FLOW: SceneSource = Object.freeze({ kit: KIT_PLAIN, scene: ControlFlowScene });
