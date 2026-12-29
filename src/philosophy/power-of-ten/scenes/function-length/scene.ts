import { assert } from '@/assert';
import { KIT_PLAIN } from '@/philosophy/engine/kit';
import { BALL_SIZE, MEASURES, STONE_STRIDE } from '@/philosophy/engine/measures';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { SUNK_SECONDS } from '@/philosophy/engine/world';
import type { Framing } from '@/philosophy/engine/framing';
import type { Leg, Mover } from '@/philosophy/engine/mover';
import type { StonePlace } from '@/philosophy/engine/stones';

const FOLD_SECONDS = 4.4;
const GAP = 12;
const GAP_SECONDS = 0.9;
const GAP_SEEN_SECONDS = 2.2;
const LEAP_RISE = 0.25;
const ROW_COUNT = 4;
const ROW_LENGTH = 5;
const ROW_STRIDE = 2.4;
const STONE_COUNT = ROW_COUNT * ROW_LENGTH;
const STONE_LAST = STONE_COUNT - 1;
const STONE_SEEN = 3;
const TRAIL = 0.42;

const LONG = create_row(MEASURES.glass_center[0] - 2.5 - STONE_STRIDE * STONE_LAST, 0, STONE_COUNT);

const FOLDED: readonly StonePlace[] = Object.freeze(
    Array.from({ length: ROW_COUNT }, (_, row) => {
        return create_row(11.1, ROW_STRIDE * (row - ROW_COUNT + 1), ROW_LENGTH);
    }).flat(),
);

const GAP_SPOT: Vector = Object.freeze([at(LONG, GAP).x, 0.2, 0] as const);

const FRAMING_FOLDED: Framing = Object.freeze({
    landscape: { fov: 34, pitch: 34, target: [15, 0.6, -3], yaw: 20 } as const,
    path: [
        [10.4, 0, 0.7],
        [10.4, 2, -7.8],
        [15.2, 3.7, -6.3],
        [18.6, 1.2, -7.8],
        [21.5, 0, 0.7],
        [20.4, 4.2, 0],
    ] as const,
    portrait: { fov: 40, pitch: 40, target: [15, 0.6, -3], yaw: 20 } as const,
    wall: [],
});

const FRAMING_LONG: Framing = Object.freeze({
    approach: LONG,
    landscape: { fov: 40, pitch: 7, target: [6, 1.2, 0], yaw: 74 } as const,
    path: [[20.4, 4.6, 0], [21.5, 0, 1.1]] as const,
    portrait: { fov: 40, pitch: 14, target: [6, 1.2, 0], yaw: 74 } as const,
    wall: [[-5, 0, 0.6], [-5, 0, -0.6]] as const,
});

class FunctionLengthScene extends Scene {
    private ball = this.world.spare();
    private folded = false;
    private mend_seconds = 0;

    public static readonly seconds = Object.freeze([8, 9, 10, 14]);

    public readonly steps = Object.freeze([
        create_step(() => this.stretch(), () => this.pose_long()),
        create_step(() => this.stumble(), () => this.pose_gap()),
        create_step(() => this.fold(), () => this.pose_folded()),
        create_step(() => this.read(), () => this.pose_read()),
    ]);

    private arrange(folded: boolean, whole: boolean): number {
        const { stones } = this.world;
        const leaving = this.world.restart();
        const delay = leaving > 0 ? leaving + SUNK_SECONDS : 0;
        const moving = folded === this.folded ? stones.remaining : FOLD_SECONDS + 0.8;
        const wait = delay + moving;
        const places = folded ? FOLDED : LONG;
        assert(wait >= 0, 'the wait time is negative');

        this.folded = folded;
        this.mend_seconds = 0;

        if (whole) {
            stones.send(GAP, at(places, GAP), { delay: wait, seconds: GAP_SECONDS });
        } else {
            stones.send(GAP, null, { delay, seconds: GAP_SECONDS / 2 });
        }

        stones.arrange(whole ? places : this.with_gap(places), {
            delay,
            first: folded ? 'z' : 'x',
            seconds: FOLD_SECONDS,
        });

        return wait;
    }

    private fold(): void {
        const wait = this.arrange(true, false);
        this.mend_seconds = wait + GAP_SEEN_SECONDS;
    }

    private leap_to(ball: Mover, to: number): readonly Leg[] {
        assert(ball.size >= 0, 'the size of the ball is negative');
        assert(to > 0, 'the stone index is not positive');

        const { world } = this;
        const far = distance(world.standing(to - 1, BALL_SIZE), world.standing(to, BALL_SIZE));

        return world.hop(ball, to - 1, to, { clearance: LEAP_RISE * far });
    }

    private pose_folded(): void {
        const { stones } = this.world;
        this.folded = true;
        stones.arrange(this.with_gap(FOLDED));
        stones.finish();
    }

    private pose_gap(): void {
        this.world.stones.cross(count_from(STONE_SEEN, GAP - 1), TRAIL);
        this.world.dunk(this.ball, GAP_SPOT[0], 0);
    }

    private pose_long(): void {
        this.world.stones.finish();
    }

    private pose_read(): void {
        const { stones } = this.world;
        this.folded = true;
        stones.arrange(FOLDED);
        stones.cross(count_from(0, GAP), TRAIL);
        this.ball.rest_on(stones.ground(GAP), BALL_SIZE);
    }

    private read(): void {
        const { world } = this;
        const wait = this.arrange(true, true);
        const ball = world.spare();
        this.ball = ball;
        world.stones.trail = TRAIL;

        const rows = Array.from({ length: ROW_COUNT }, (_, row) => {
            const first = row * ROW_LENGTH;
            const last = first + ROW_LENGTH - 1;
            const hops = world.hops(ball, count_from(first, last));

            return row === 0 ? hops : [...this.leap_to(ball, first), ...hops];
        });

        world.send(ball, wait + 0.6, [
            ...world.surface(ball, 0),
            ...rows.flat(),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private stretch(): void {
        this.arrange(false, false);
    }

    private stumble(): void {
        const { world } = this;
        const wait = this.arrange(false, false);
        const ball = world.spare();
        this.ball = ball;
        world.stones.trail = TRAIL;

        world.send(ball, wait, [
            ...world.enter(ball, STONE_SEEN),
            ...world.hops(ball, count_from(STONE_SEEN, GAP - 1)),
            ...world.dive(ball, GAP - 1, GAP_SPOT),
        ]);
    }

    private with_gap(places: readonly StonePlace[]): readonly (StonePlace | null)[] {
        assert(places.length === STONE_COUNT, 'the number of stones is incorrect');

        return places.map((place, index) => (index === GAP ? null : place));
    }

    public override get focus(): Vector {
        if (this.ball.size > 0) return this.ball.spot;

        return this.folded ? MEASURES.glass_center : GAP_SPOT;
    }

    public override get framing(): Framing {
        return this.folded ? FRAMING_FOLDED : FRAMING_LONG;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (this.mend_seconds <= 0) return;

        this.mend_seconds -= paced;

        if (this.mend_seconds > 0) return;

        const { stones } = this.world;
        stones.send(GAP, at(FOLDED, GAP), { seconds: GAP_SECONDS });
        stones.light(GAP, 1);
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.folded = false;
        this.mend_seconds = 0;
        stones.arrange(this.with_gap(LONG));
        stones.finish();
    }
}

export const FUNCTION_LENGTH: SceneSource = Object.freeze({
    kit: KIT_PLAIN,
    scene: FunctionLengthScene,
});
