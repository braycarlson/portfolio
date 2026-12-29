import { assert } from '@/assert';
import { clamp, ease, mix, smooth } from '@/philosophy/engine/easing';
import { KIT_PLAIN } from '@/philosophy/engine/kit';
import { BALL_SIZE, MEASURES, STONE_STRIDE } from '@/philosophy/engine/measures';
import { create_step, Scene, type SceneSource } from '@/philosophy/engine/scene';
import { at, type Vector } from '@/philosophy/engine/vector';
import { SUNK_SECONDS } from '@/philosophy/engine/world';
import type { Framing } from '@/philosophy/engine/framing';
import type { Leg, Mover } from '@/philosophy/engine/mover';
import type { Arrangement, StonePlace } from '@/philosophy/engine/stones';

const ANGLE_FIRST = 2.5;
const LAP_SECONDS_MIN = 2;
const RADIUS_INNER = 2.5;
const SINK_SECONDS = 1.1;
const STONE_COUNT = 20;
const STONE_LAST = STONE_COUNT - 1;
const STONE_POSED = 12;
const WIND_EASE = 7;
const WIND_LAG = 0.5;
const WIND_SECONDS = 3.4;

const MOVING: Arrangement = Object.freeze({ seconds: 2.2, stagger: 0.02 });
const RISING: Arrangement = Object.freeze({ seconds: 0.9, stagger: 0.09 });

const RADIUS_OUTER = STONE_STRIDE * STONE_COUNT / (2 * Math.PI);

const FRAMING: Framing = Object.freeze({
    landscape: { fov: 34, pitch: 27, target: MEASURES.glass_center, yaw: 30 } as const,
    path: [
        [14.3, 0, 0],
        [15.2, 1, -3],
        [25.6, 1, 3],
        [26.5, 0, 0],
        [20.4, 0, 6],
        [20.4, 1.2, -6],
        [16.1, 0, 4.4],
        [24.7, 0, 4.4],
        [20.4, 4.4, 0],
    ] as const,
    portrait: { fov: 40, pitch: 34, target: MEASURES.glass_center, yaw: 30 } as const,
    wall: [],
});

function place_around(angle: number, radius: number): StonePlace {
    assert(Number.isFinite(angle), 'the angle is not finite');
    assert(radius > MEASURES.glass_radius, 'the stone is not outside the glass');

    const [x, , z] = MEASURES.glass_center;

    return { x: x + radius * Math.cos(angle), yaw: angle, z: z + radius * Math.sin(angle) };
}

function create_winding(share: number, first: number): readonly StonePlace[] {
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');
    assert(first < STONE_COUNT, 'the stone index is out of range');

    let angle = ANGLE_FIRST - 2 * Math.PI * first / STONE_COUNT;
    let before = RADIUS_OUTER;

    const places = Array.from({ length: STONE_COUNT }, (_, index) => {
        const early = WIND_LAG * Math.sqrt(1 - index / STONE_LAST);
        const wound = smooth(early, early + 1 - WIND_LAG, share) * index / STONE_LAST;
        const radius = mix(RADIUS_OUTER, RADIUS_INNER, wound);
        const along = Math.sqrt(STONE_STRIDE ** 2 - (before - radius) ** 2);
        assert(along > 0, 'the distance along the spiral is not positive');

        if (index > 0) angle -= 2 * along / (before + radius);

        before = radius;

        return place_around(angle, radius);
    });

    return places.map((_, index) => at(places, (index - first + STONE_COUNT) % STONE_COUNT));
}

function count_around(first: number): readonly number[] {
    assert(first < STONE_COUNT, 'the stone index is out of range');

    return Array.from({ length: STONE_COUNT }, (_, index) => (first + index) % STONE_COUNT);
}

class LoopBoundsScene extends Scene {
    private ball = this.world.spare();
    private circling = false;
    private first = 0;
    private wants: 'ring' | 'spiral' = 'ring';
    private wind_pace = 0;
    private winds_in = 0;
    private worn = false;
    private wound = 0;

    public static readonly seconds = Object.freeze([14, 15, 15]);

    public readonly steps = Object.freeze([
        create_step(() => this.circle(), () => this.pose_ring()),
        create_step(() => this.close_in(), () => this.pose_spiral()),
        create_step(() => this.recount(), () => this.pose_whole()),
    ]);

    private arrange(wants: 'ring' | 'spiral', plan: Arrangement, spared: readonly Mover[]): number {
        assert(wants.length > 0, 'the arrangement name is empty');
        assert((plan.seconds ?? 0) > 0, 'the duration is not positive');
        assert(spared.length <= 1, 'more than 1 ball is spared');

        const { stones } = this.world;
        const goal = wants === 'spiral' ? 1 : 0;
        const left = Math.abs(this.wound - goal);
        const leaving = this.world.restart(spared);
        const delay = leaving > 0 ? leaving + SUNK_SECONDS : 0;
        const winding = left > 0 ? delay + WIND_SECONDS * left : 0;
        this.circling = false;
        this.wants = wants;
        this.winds_in = delay;
        this.worn = false;
        stones.arrange(create_winding(goal, this.first), { ...plan, delay });

        const moving = Math.max(winding, stones.remaining);
        const wait = moving > 0 ? moving + 0.3 : delay;
        assert(wait >= 0, 'the wait time is negative');

        return wait;
    }

    private board(): Mover | null {
        const { ball, world } = this;
        const index = ball.size > 0 ? world.stones.find(ball.goal) : null;

        if (index === null) return null;
        if (this.worn) return null;

        const opens = this.wound > 0 ? index === this.first : true;

        if (!opens) return null;

        ball.halt();
        this.first = index;

        return ball;
    }

    private circle(): void {
        const { world } = this;
        const rider = this.board();
        const wait = this.arrange('ring', MOVING, rider ? [rider] : []);

        if (rider) {
            world.send(rider, wait + 0.4, this.lap());
        } else {
            const ball = world.spare();
            this.ball = ball;
            world.send(ball, wait + 0.4, [...world.surface(ball, this.first), ...this.lap()]);
        }

        this.circling = true;
    }

    private close_in(): void {
        const rider = this.board();
        this.wind_in(rider, this.arrange('spiral', MOVING, rider ? [rider] : []));
    }

    private lap(): readonly Leg[] {
        const { ball, first, world } = this;
        assert(this.wants === 'ring', 'the stones are not in a ring');

        return world.hops(ball, [...count_around(first), first]);
    }

    private pose_ring(): void {
        this.ball.rest_on(this.world.stones.ground(3), BALL_SIZE);
    }

    private pose_spiral(): void {
        const { stones } = this.world;
        const spiral = create_winding(1, 0);
        this.wants = 'spiral';
        this.wound = 1;
        stones.arrange(spiral.map((place, index) => (index < STONE_POSED ? null : place)));
        stones.finish();
        this.ball.rest_on(stones.ground(STONE_POSED), BALL_SIZE);
    }

    private pose_whole(): void {
        const { stones } = this.world;
        this.wants = 'spiral';
        this.wound = 1;
        stones.arrange(create_winding(1, 0));
        stones.finish();
        this.ball.rest_on(stones.ground(0), BALL_SIZE);
    }

    private recount(): void {
        const rider = this.board();
        this.wind_in(rider, this.arrange('spiral', RISING, rider ? [rider] : []) + 0.8);
    }

    private sink(index: number): void {
        assert(index <= STONE_LAST, 'the stone index is out of range');

        this.worn = true;
        this.world.stones.send(index, null, { seconds: SINK_SECONDS });
    }

    private wind(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const goal = this.wants === 'spiral' ? 1 : 0;
        const heading = this.winds_in > 0 ? 0 : Math.sign(goal - this.wound);
        this.wind_pace = ease(this.wind_pace, heading, WIND_EASE, elapsed);
        this.winds_in = Math.max(0, this.winds_in - elapsed);

        if (this.wound === goal) return;

        this.wound = clamp(this.wound + this.wind_pace * elapsed / WIND_SECONDS, 0, 1);
        const places = this.wound === goal ? [] : create_winding(this.wound, this.first);
        this.world.stones.guide(places);
    }

    private wind_in(rider: Mover | null, wait: number): void {
        assert(rider === null || rider.size > 0, 'the size of the rider is not positive');
        assert(wait >= 0, 'the wait time is negative');

        const { world } = this;
        const ball = rider ?? world.spare();
        const path = count_around(this.first);
        const last = at(path, STONE_LAST);
        this.ball = ball;

        const hops = path.slice(1).flatMap((to, index) => {
            const from = at(path, index);
            const rests = index === 0 ? rider !== null : false;

            return world.hop(ball, from, to, { rests }, () => this.sink(from));
        });

        world.send(ball, wait, [
            ...rider ? [] : world.surface(ball, this.first),
            ...hops,
            ...world.into_glass(last, {}, () => this.sink(last)),
        ]);
    }

    public override get focus(): Vector {
        return this.ball.size > 0 ? this.ball.spot : MEASURES.glass_center;
    }

    public override get framing(): Framing {
        return FRAMING;
    }

    public override get over(): boolean {
        return this.circling ? true : super.over;
    }

    public override advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.wind(paced);

        if (!this.circling) return;
        if (this.ball.remaining > LAP_SECONDS_MIN) return;

        this.ball.append(this.lap());
    }

    public override prepare(): void {
        const { stones } = this.world;
        this.ball = this.world.spare();
        this.circling = false;
        this.first = 0;
        this.wants = 'ring';
        this.wind_pace = 0;
        this.winds_in = 0;
        this.worn = false;
        this.wound = 0;
        stones.arrange(create_winding(0, 0));
        stones.finish();
    }
}

export const LOOP_BOUNDS: SceneSource = Object.freeze({ kit: KIT_PLAIN, scene: LoopBoundsScene });
