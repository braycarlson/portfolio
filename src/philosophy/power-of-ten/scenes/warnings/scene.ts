import { assert } from '@/assert';
import { BALL_SIZE, MEASURES, STONE_STRIDE } from '@/philosophy/engine/measures';
import {
    create_roll,
    create_throw,
    create_wait,
    type Leg,
    type Mover,
} from '@/philosophy/engine/mover';
import { count_from, create_row } from '@/philosophy/engine/path';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { at, type Vector } from '@/philosophy/engine/vector';
import { BEAT_SECONDS, HOP_IN_TIME, LEAP_IN_TIME } from '@/philosophy/engine/world';
import { CRACK_NONE, CrackedStone, CRACKS } from './cracked';
import cracked_props from './cracked.glsl?raw';
import type { Bound } from '@/philosophy/engine/bounds';
import type { CloseUp, Framing } from '@/philosophy/engine/framing';
import type { Uniforms } from '@/philosophy/engine/gpu';

const BALL_GAP_SECONDS = 5.5 * BEAT_SECONDS;
const CRACK_LAST = CRACKS.length - 1;
const CRACKED = 3;
const RISE_SECONDS = 1.6;
const SLIP = 0.42;
const ROW = create_row(6, 0, 8);
const SINK_SECONDS = 0.9;
const STEP_FALL = 2;
const STEP_LAST = 3;
const STONE_LAST = ROW.length - 1;
const TRAIL = 0.42;

const PLACE = at(ROW, CRACKED);

const CLOSE: CloseUp = Object.freeze({
    about: [PLACE.x - 2.3, 0, 0] as const,
    flights: true,
    path: [
        [PLACE.x - 2.5, 0, 0.7],
        [PLACE.x + 2.5, 0, 0.7],
        [PLACE.x - 2.5, 0, -0.7],
        [PLACE.x + 2.5, 0, -0.7],
        [PLACE.x + 2 * STONE_STRIDE, 2.5, 0],
        [PLACE.x, 0, 1.6],
    ] as const,
    wall: [[PLACE.x + 2 * STONE_STRIDE - 0.55, 0, 0.55]] as const,
    zoom_max: 3.4,
});

const CLOSE_FALL: CloseUp = Object.freeze({
    ...CLOSE,
    about: [PLACE.x, 0, 0] as const,
    flights: false,
});

const FRAMING: Framing = Object.freeze({
    approach: ROW,
    landscape: { fov: 34, pitch: 28, target: [13, 0.8, 0], yaw: 14 } as const,
    path: [[5.2, 0, 0.8], [20.4, 4.4, 0], [21.5, 0, 1.1]] as const,
    portrait: { fov: 40, pitch: 33, target: [13, 0.8, 0], yaw: 46 } as const,
    wall: [],
});

class WarningsScene extends Scene {
    private near = false;
    private renewal: 'none' | 'rising' | 'sinking' = 'none';
    private seconds = 0;
    private stone = this.create_stone();

    public static readonly seconds = Object.freeze([10, 13, 9, 11]);

    public readonly steps = Object.freeze([
        create_step(() => this.cross(), () => this.pose_cracked(0)),
        create_step(() => this.wear(), () => this.pose_cracked(CRACK_LAST)),
        create_step(() => this.fail(), () => this.pose_broken()),
        create_step(() => this.replace(), () => this.pose_mended()),
    ]);

    private crack(ball: Mover, stage: number): void {
        assert(ball.size > 0, 'the size of the ball is not positive');
        assert(stage < CRACKS.length, 'the crack stage is out of range');

        this.stone.wear(at(CRACKS, stage));
        this.world.pond.cues.add('crack', ball.spot, (stage + 1) / CRACKS.length);
    }

    private create_stone(): CrackedStone {
        const { stones } = this.world;
        stones.hidden = CRACKED;

        return new CrackedStone(stones, CRACKED);
    }

    private cross(): void {
        const wait = this.start(1);
        const ball = this.world.spare();

        this.world.send(ball, wait + 1.2, [
            create_wait(0.7, () => {
                this.near = true;
            }),
            ...this.route(ball, 1),
        ]);
    }

    private fail(): void {
        const { stone, world } = this;
        const wait = this.start(CRACK_LAST);
        const ball = world.spare();
        const from = world.standing(CRACKED, BALL_SIZE);
        const edge = [from[0] + 0.05, from[1], from[2] + SLIP] as const;
        const to = [from[0] + 0.2, 0, from[2] + 1.85] as const;
        this.near = true;

        world.send(ball, wait + 0.6, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, CRACKED)),
            create_wait(0, () => {
                stone.snap();
                world.pond.cues.add('snap', ball.spot, 1);
                world.shake = 0.3;
            }),
            create_wait(0.24),
            create_roll(0.34, [0.05, SLIP], [0.3, 3.4]),
            create_throw({ from: edge, to, top: from[1] + 0.001 }),
            world.sink(ball),
        ]);
    }

    private pose_broken(): void {
        this.near = true;
        this.stone.mend(at(CRACKS, CRACK_LAST));
        this.stone.snap();
        this.stone.settle();
        this.world.stones.cross(count_from(0, CRACKED - 1), TRAIL);
        this.world.spare().rest_on(this.world.stones.ground(CRACKED - 1), BALL_SIZE);
    }

    private pose_cracked(stage: number): void {
        assert(stage < CRACKS.length, 'the crack stage is out of range');

        this.near = true;
        this.stone.mend(at(CRACKS, stage));
        this.world.stones.cross(count_from(0, CRACKED + 1), TRAIL);
        this.world.spare().rest_on(this.world.stones.ground(CRACKED + 1), BALL_SIZE);
    }

    private pose_mended(): void {
        this.stone.mend(CRACK_NONE);
        this.world.stones.cross(count_from(0, STONE_LAST), TRAIL);
        this.world.fill_glass(this.world.spare());
    }

    private renew(): number {
        this.renewal = 'sinking';
        this.seconds = SINK_SECONDS;
        this.world.stones.send(CRACKED, null, { seconds: SINK_SECONDS });

        const wait = SINK_SECONDS + RISE_SECONDS;
        assert(wait > 0, 'the wait time is not positive');

        return wait;
    }

    private replace(): void {
        const { world } = this;
        const leaving = world.restart();
        this.near = false;
        world.stones.trail = TRAIL;

        const wait = Math.max(leaving, this.renew());
        const ball = world.spare();

        world.send(ball, wait + 0.2, [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, STONE_LAST)),
            ...world.into_glass(STONE_LAST),
        ]);
    }

    private route(ball: Mover, stage: number): readonly Leg[] {
        assert(ball.size >= 0, 'the size of the ball is negative');
        assert(stage < CRACKS.length, 'the crack stage is out of range');

        const { world } = this;

        return [
            ...world.enter(ball, 0),
            ...world.hops(ball, count_from(0, CRACKED), HOP_IN_TIME),
            create_wait(0, () => this.crack(ball, stage)),
            ...world.hops(ball, count_from(CRACKED, STONE_LAST), HOP_IN_TIME),
            ...world.into_glass(STONE_LAST, LEAP_IN_TIME),
        ];
    }

    private start(stage_last: number): number {
        assert(stage_last < CRACKS.length, 'the crack stage is out of range');

        const { stone, world } = this;
        const leaving = world.restart();
        world.stones.trail = TRAIL;

        if (stone.broken) return Math.max(leaving, this.renew());
        if (stone.reach === 0) return Math.max(leaving, this.renew());
        if (stone.reach > at(CRACKS, stage_last).reach) return Math.max(leaving, this.renew());

        return leaving;
    }

    private wear(): void {
        const wait = this.start(1);
        this.near = true;

        for (const [turn, stage] of count_from(2, CRACK_LAST).entries()) {
            const ball = this.world.spare();
            this.world.send(ball, wait + 0.5 + BALL_GAP_SECONDS * turn, this.route(ball, stage));
        }
    }

    public override get bounds(): readonly Bound[] {
        return this.stone.bounds;
    }

    public override get close_up(): CloseUp | null {
        if (!this.near) return null;

        return this.step === STEP_FALL ? CLOSE_FALL : CLOSE;
    }

    public override get focus(): Vector {
        return this.near ? [PLACE.x, MEASURES.stone_top, 0] : [PLACE.x + 4, BALL_SIZE, 0];
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get uniforms(): Uniforms {
        return this.stone.uniforms;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.stone.advance(paced);

        if (this.renewal === 'none') return;

        this.seconds -= paced;

        if (this.seconds > 0) return;

        if (this.renewal === 'sinking') {
            this.stone.mend(this.step === STEP_LAST ? CRACK_NONE : at(CRACKS, 0));
            this.world.stones.send(CRACKED, PLACE, { seconds: RISE_SECONDS });
            this.renewal = 'rising';
            this.seconds = RISE_SECONDS;
        } else {
            this.renewal = 'none';
        }
    }

    public override prepare(): void {
        this.near = false;
        this.renewal = 'none';
        this.stone = this.create_stone();
        this.stone.mend(at(CRACKS, 0));
        this.world.stones.arrange(ROW);
        this.world.stones.finish();
    }
}

export const WARNINGS: SceneSource = Object.freeze({
    kit: Object.freeze({ props: cracked_props }),
    scene: WarningsScene,
});
