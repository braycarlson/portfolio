import { assert } from '@/assert';
import { is_inside, type Look } from './camera';
import { Drops } from './drops';
import { ease, mix_vector } from './easing';
import { Glass } from './glass';
import { Nest, Plinth, type Barrier, type Ground } from './ground';
import { BALL_SIZE, CUBE_SIZE, GRAVITY, MEASURES, STONE_STRIDE } from './measures';
import {
    add_seconds,
    create_arc,
    create_plunge,
    create_roll,
    create_throw,
    create_wait,
    find_seconds,
    find_top,
    Mover,
    type Leg,
} from './mover';
import { Pond } from './pond';
import { create_random, type Random } from './random';
import { Stones } from './stones';
import {
    add,
    at,
    distance,
    is_vector,
    length,
    scale,
    subtract,
    type Pair,
    type Vector,
} from './vector';
import type { CueKind } from './cues';
import type { Scenery } from './pieces';
import type { Wake } from './wakes';

const AIR_LOUDEST = 1.5;
const AIR_SPEED = 13;
const BEAT_NEAR = 1e-6;
const BEAT_PARTS = 2;
const CUBE_ROUND = 1.24;
const CUBE_WEIGHT = 1.6;
const DEPTH_AWASH = 0.7;
const DEPTH_DIP = 0.05;
const DEPTH_HALF = 0.1;
const DEPTH_STONE = -0.65;
const DEPTH_SUNK = -1.6;
const DEPTH_WET = 0.7;
const DUNK_PACE = 7;
const DUNK_STEPS = 12;
const HOP_CLEARANCE = 0.42;
const HOP_SECONDS = 0.075;
const HOP_SECONDS_CUBE = 0.15;
const HOP_SPEED = 5;
const HOP_STRAY = 0.012;
const HUSH_SPEED = 1.5;
const IN_TOP = 3.9;
const LAMP_BRIGHT = 1.35;
const LAMP_COOLING = 7;
const LEAVE_BESIDE = 0.25;
const LEAVE_BOXY = 0.35;
const LEAVE_CLEARANCE = 0.4;
const LEAVE_FENCE = 0.48;
const LEAVE_FLAT = 0.2;
const LEAVE_REACHES = Object.freeze([1.85, 2.4, 3.1, 3.9, 4.8, 5.8]);
const LEAVE_ROOM = 1.66;
const LEAVE_SECONDS = 0.85;
const LEAVE_TURNS = Object.freeze([0, 0.3, -0.3, 0.7, -0.7, 1.1, -1.1, Math.PI, 2.6, -2.6]);
const LEAVE_WAIT = 0.12;
const OUT_BASE = 1.86;
const OUT_REACHES = Object.freeze([2.6, 3.2, 4, 5, 6.2, 7.4]);
const OUT_RISE = 0.96;
const OUT_WAYS = Object.freeze([2.1, 1.8, 2.4, 1.4, 1, 0.6, 0.2, -0.4, -1, -1.6]);
const OUT_WAYS_ASIDE = Object.freeze([1.25, 0.95, 0.55, 0.15, -0.35, -0.85, -1.25]);
const PACE_RATE = 16;
const PLUNGE_SPEED = 8;
const REACH = 0.15;
const REACH_CUBE = 0.05;
const REACH_GLASS = 0.08;

const RISE_ANGLES = Object.freeze([
    -0.54,
    1.7,
    -1.04,
    -1.54,
    1.2,
    0.46,
    -0.04,
    2.2,
    -2.04,
    2.7,
    -2.54,
    Math.PI,
]);

const RISE_CLEARANCE = 0.55;
const RISE_GAP = 0.02;
const RISE_NEAR = 0.01;
const RISE_GLASS = 1.75;
const RISE_REACH = 2.35;
const RISE_ROOM = 0.08;
const RISE_STEP = 0.2;
const RISES_MAX = 16;
const SCATTER_ALONG = 0.06;
const SCATTER_ASIDE = 0.1;
const SEED = 11;
const SETTLE_SECONDS = 0.4;
const SHAKE_RATE = 7;
const SHOVE_BALL = 0.3;
const SHOVE_SPEED = 10;
const SINK_SECONDS = 1.3;
const SPREAD_CUBE = 0.35;
const WAY_PARTS = 8;
const WIND_REACH = 1.35;
const WIND_SECONDS = 0.32;

const PLINTH_TOP = MEASURES.glass_center[1] - MEASURES.glass_radius + 0.02;

export const BEAT_SECONDS = HOP_SECONDS + 2 * Math.sqrt(2 * HOP_CLEARANCE / GRAVITY);
export const HOP_IN_TIME: Hop = Object.freeze({ seconds: BEAT_SECONDS });
export const LEAP_IN_TIME: Hop = Object.freeze({ contact: 0.045, seconds: 2 * BEAT_SECONDS });
export const SUNK_SECONDS = 0.25;

export interface Hop {
    readonly clearance?: number;
    readonly contact?: number;
    readonly rests?: boolean;
    readonly seconds?: number;
    readonly size?: number;
    readonly slow?: boolean;
    readonly steady?: boolean;
    readonly turns?: number;
}

export interface Leap {
    readonly clearance: number;
    readonly ground: Ground;
    readonly in_time?: boolean;
    readonly reach?: number;
    readonly rests?: boolean;
    readonly spread?: number;
    readonly to: Vector;
}

export interface Viewer {
    readonly ahead: Look | null;
}

interface Timing {
    readonly contact: number;
    readonly flight: number;
}

function heading_of(from: Vector, to: Vector): Vector {
    assert(is_vector(from, to), 'the start or the end position is not a valid vector');

    const way = [to[0] - from[0], 0, to[2] - from[2]] as const;
    const far = length(way);

    return far > 0 ? scale(way, 1 / far) : way;
}

function reach_for(far: number): number {
    assert(far > 0, 'the jump distance is not positive');

    const reach = REACH * Math.sqrt(Math.min(1, STONE_STRIDE / far));
    assert(reach <= REACH, 'the reach exceeds the maximum reach');

    return reach;
}

function rising_to(goal: Vector, way: Vector): Vector {
    assert(is_vector(goal, way), 'the goal or the direction is not a valid vector');

    const beside = subtract(goal, scale(way, RISE_REACH));

    return [beside[0], DEPTH_SUNK, beside[2]];
}

function wind_up(pace: Vector): number {
    assert(is_vector(pace), 'the velocity is not a valid vector');

    const seconds = Math.min(WIND_SECONDS, WIND_REACH / Math.max(length(pace), 1));
    assert(seconds > 0, 'the wind up time is not positive');

    return seconds;
}

export class World {
    private beat_start = 0;
    private readonly going = new Set<Mover>();
    private pace_goal = 1;
    private readonly plinth = new Plinth([MEASURES.glass_center[0], PLINTH_TOP, 0]);
    private random: Random = create_random(SEED);
    private slam_pace = 1;
    private slam_seconds = 0;
    private readonly wakes = new Map<Mover, Wake>();

    public readonly balls = Array.from({ length: MEASURES.ball_total }, () => new Mover());
    public barriers: readonly Barrier[] = [];
    public readonly cube = new Mover(CUBE_WEIGHT, true);
    public readonly drops = new Drops();
    public readonly glass = new Glass();
    public glows_from = 0;
    public lamp = 0;
    public lamp_goal = 1;
    public lamp_rate = 1.4;
    public readonly nest = new Nest();
    public pace = 1;
    public readonly pond = new Pond();
    public shake = 0;
    public side: 1 | -1 = 1;
    public readonly stones = new Stones(this.pond);
    public time = 0;
    public viewer: Viewer | null = null;

    private get scenery(): Scenery {
        const { cube, plinth, pond, stones } = this;

        return { cube, pond, shining: stones.shining, top: PLINTH_TOP - plinth.sunk };
    }

    private find_kind(mover: Mover, ground: Ground): CueKind {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(ground.rate > 0, 'the rate of the ground is not positive');

        if (mover.boxy) return 'cube';
        if (ground === this.nest) return 'bowl';

        return this.stones.find(ground) === null ? 'deck' : 'stone';
    }

    private find_open(
        index: number,
        balls: readonly Vector[],
        sinking: readonly Vector[],
    ): Vector {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(balls.length < 2 * this.movers.length, 'the number of ball positions is too large');
        assert(sinking.length < this.movers.length, 'the number of sinking movers is too large');

        const goal = this.standing(index, BALL_SIZE);
        const look = this.viewer?.ahead ?? null;
        const [glass_x, , glass_z] = MEASURES.glass_center;

        const others = Array.from({ length: MEASURES.stone_total }, (_, other) => other)
            .filter((other) => (other === index ? false : this.stones.stays(other)));

        const ways = RISE_ANGLES.map((angle) => {
            const way = [Math.cos(angle), 0, Math.sin(angle)] as const;
            const from = rising_to(goal, way);
            const arc = create_arc(from, goal, goal[1] + RISE_CLEARANCE);

            const gaps = others.map((other) => {
                return Math.min(...arc.map((spot) => this.stones.gap(other, spot))) - BALL_SIZE;
            });

            const beside = balls.map((ball) => {
                return Math.min(...arc.map((spot) => distance(spot, ball))) - 2 * BALL_SIZE;
            });

            const wet = arc.filter((spot) => spot[1] < BALL_SIZE);

            const past = sinking.map(([x, , z]) => {
                const flat = wet.map((spot) => Math.hypot(spot[0] - x, spot[2] - z));

                return Math.min(...flat) - 2 * BALL_SIZE;
            });

            const glass = Math.hypot(glass_x - from[0], glass_z - from[2]) - RISE_GLASS;
            const seen = look ? is_inside(look, [from[0], 0, from[2]], BALL_SIZE) : true;

            return { room: Math.min(RISE_ROOM, glass, ...gaps, ...beside, ...past), seen, way };
        });

        const open = ways.filter(({ room }) => room >= RISE_ROOM);
        const best = ways.reduce((found, next) => (next.room > found.room ? next : found));

        return (open.find(({ seen }) => seen) ?? open[0] ?? best).way;
    }

    private find_others(mover: Mover): readonly Vector[] {
        assert(mover.size >= 0, 'the size of the mover is negative');

        return this.movers
            .filter((other) => (other === mover ? false : other.size > 0))
            .filter(({ spot }) => spot[1] > DEPTH_SUNK)
            .flatMap(({ ahead, spot }) => [ahead, spot]);
    }

    private find_water(mover: Mover): Vector {
        assert(mover.size > 0, 'the size of the mover is not positive');

        const from = mover.standing;
        const home = this.is_home(mover);
        const others = this.find_others(mover);

        const taken = [
            MEASURES.glass_center,
            ...Array.from({ length: this.stones.count }, (_, index) => this.stones.slab(index))
                .map(({ center }) => center)
                .filter((center) => center[1] > DEPTH_STONE),
        ];

        const look = this.viewer?.ahead ?? null;
        const reaches = home ? OUT_REACHES : LEAVE_REACHES;
        const ways = this.find_ways(mover);

        const spots = reaches.flatMap((reach) => ways.map((angle) => {
            const x = from[0] + reach * Math.cos(angle);
            const z = from[2] + reach * Math.sin(angle);
            const spot = [x, DEPTH_HALF, z] as const;
            const gaps = taken.map((other) => Math.hypot(other[0] - x, other[2] - z));
            const beside = others.map((other) => Math.hypot(other[0] - x, other[2] - z));
            const fences = this.barriers.map((barrier) => barrier.distance(spot) + LEAVE_FENCE);
            const room = Math.min(...gaps, ...beside.map((gap) => gap - LEAVE_BESIDE), ...fences);

            return { room, spot };
        }));

        const least = LEAVE_ROOM + (mover.boxy ? LEAVE_BOXY : 0);
        const free = spots.filter(({ room }) => room >= least);
        const best = spots.reduce((found, next) => (next.room > found.room ? next : found));

        const open = free.filter(({ spot }) => {
            const over = LEAVE_CLEARANCE + LEAVE_FLAT * distance(from, spot);

            return this.is_clear(mover, create_arc(from, spot, from[1] + over), []);
        });

        const seen = open.find(({ spot }) => (look ? is_inside(look, spot, mover.size) : true));

        return (seen ?? open[0] ?? free[0] ?? best).spot;
    }

    private find_ways(mover: Mover): readonly number[] {
        assert(mover.size > 0, 'the size of the mover is not positive');

        if (this.is_home(mover)) {
            const awaited = this.movers.some((other) => other.heads(this.nest));

            return awaited ? OUT_WAYS_ASIDE : OUT_WAYS;
        }

        const ahead = Math.PI / 2 * (mover.standing[2] < 0 ? -1 : this.side);

        return LEAVE_TURNS.map((turn) => ahead + turn);
    }

    private follow(mover: Mover): void {
        assert(mover.size >= 0, 'the size of the mover is negative');

        const { cues } = this.pond;
        const speed = length(mover.velocity);

        for (const { ground, late, speed: hit } of mover.hits) {
            const stone = this.stones.find(ground);
            const worn = stone === this.stones.hidden ? this.stones.worn : 0;
            const detail = { late, stone, worn };
            cues.add(this.find_kind(mover, ground), mover.spot, hit / HOP_SPEED, detail);
        }

        if (mover.ground) return;
        if (mover.spot[1] < mover.size) return;

        cues.flow('air', Math.min(AIR_LOUDEST, (speed / AIR_SPEED) ** 3));
    }

    private go_down(mover: Mover): number {
        assert(mover.goal === this.plinth, 'the goal of the mover is not the plinth');

        mover.drop();
        const wait = this.glass.mend(mover.ground ? 0 : mover.remaining + SETTLE_SECONDS);
        const left = Math.max(0, wait - mover.remaining);
        mover.append([create_wait(left, () => mover.hide())]);

        return wait;
    }

    private is_clear(mover: Mover, arc: readonly Vector[], resting: readonly Mover[]): boolean {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(arc.length > 0, 'the arc has no points');
        assert(resting.every(({ size }) => size > 0), 'the size of a mover is not positive');

        const ends = [at(arc, 0), at(arc, arc.length - 1)];
        const room = mover.size + RISE_GAP;

        const apart = resting.every(({ size, spot }) => {
            const near = Math.min(...ends.map((end) => distance(end, spot)));
            const least = Math.min(room + size, near - RISE_NEAR);

            return arc.every((place) => distance(place, spot) > least);
        });

        const past = this.barriers.every((barrier) => {
            const least = Math.min(room, ...ends.map((end) => barrier.distance(end) - RISE_NEAR));

            return arc.every((place) => barrier.distance(place) > least);
        });

        return apart && past;
    }

    private jostle(mover: Mover, elapsed: number): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (mover.size === 0) return;
        if (!mover.falling) return;

        const { count } = this.stones;

        for (let index = 0; index < count; index += 1) {
            const overlap = this.stones.overlap(index, mover.spot, mover.size);
            const far = length(overlap);

            if (far === 0) continue;

            const { center } = this.stones.slab(index);
            const offset = [mover.spot[0] - center[0], mover.spot[2] - center[2]] as const;
            const [x, y, z] = scale(overlap, Math.min(1, SHOVE_SPEED * elapsed / far));
            mover.shift([x * SHOVE_BALL, 0, z * SHOVE_BALL]);
            this.stones.shove(index, offset, [x * (SHOVE_BALL - 1), -y, z * (SHOVE_BALL - 1)]);
        }
    }

    private make_way(): void {
        const home = this.movers.find((mover) => (mover.size > 0 ? this.is_home(mover) : false));

        if (!home) return;
        if (home.falling) return;

        home.follow(this.leave(home));
    }

    private rise_in_time(
        mover: Mover,
        [from, to]: readonly [Vector, Vector],
        { contact, flight }: Timing,
        resting: readonly Mover[],
    ): number {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(is_vector(from, to), 'the start or the end position is not a valid vector');
        assert(contact >= 0, 'the contact time is negative');
        assert(flight > 0, 'the flight time is not positive');
        assert(resting.every(({ size }) => size > 0), 'the size of a mover is not positive');

        const part = BEAT_SECONDS / BEAT_PARTS;
        const parts = Math.round((contact + flight) / part);

        const tops = Array.from({ length: RISES_MAX }, (_, more) => {
            return find_top(from, to, (parts + more) * part - contact);
        });

        const clear = tops.find((top) => this.is_clear(mover, create_arc(from, to, top), resting));
        const top = clear ?? at(tops, 0);
        assert(top >= Math.max(from[1], to[1]), 'the top is below the start or the end');

        return top;
    }

    private rise_over(
        mover: Mover,
        [from, to]: readonly [Vector, Vector],
        clearance: number,
        resting: readonly Mover[] = [],
    ): number {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(is_vector(from, to), 'the start or the end position is not a valid vector');
        assert(clearance > 0, 'the clearance is not positive');
        assert(resting.every(({ size }) => size > 0), 'the size of a mover is not positive');

        const high = Math.max(from[1], to[1]);
        let rise = clearance;

        for (let guard = 0; guard < RISES_MAX; guard += 1) {
            if (this.is_clear(mover, create_arc(from, to, high + rise), resting)) break;

            rise += RISE_STEP;
        }

        assert(rise >= clearance, 'the rise is less than the clearance');

        return rise;
    }

    private scatter(way: Vector, reach: number, spread: number): Pair {
        assert(is_vector(way), 'the direction is not a valid vector');
        assert(Number.isFinite(reach), 'the reach is not finite');
        assert(spread >= 0, 'the spread is negative');

        const along = reach + SCATTER_ALONG * spread * (2 * this.random() - 1);
        const aside = SCATTER_ASIDE * spread * (2 * this.random() - 1);

        return [way[0] * along - way[2] * aside, way[2] * along + way[0] * aside];
    }

    private see_off(mover: Mover): number {
        assert(mover.size >= 0, 'the size of the mover is negative');

        if (mover.size === 0) {
            mover.follow([]);

            return 0;
        }

        this.going.add(mover);

        if (mover.goal === this.plinth) return this.go_down(mover);

        const lands = mover.ground === null ? mover.goal !== null : false;
        let wait = 0;

        if (mover.falling) {
            mover.cut();
            wait = Math.max(0, mover.remaining - SINK_SECONDS);
        } else if (lands) {
            mover.drop();
            wait = mover.remaining + LEAVE_SECONDS;
            mover.append([create_wait(LEAVE_WAIT, () => mover.insert(this.leave(mover)))]);
        } else {
            const legs = this.leave(mover);
            wait = add_seconds(legs) - SINK_SECONDS + (mover.boxy ? SUNK_SECONDS : 0);
            mover.follow(legs);
        }

        assert(wait >= 0, 'the wait time is negative');

        return wait;
    }

    private shine(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { lit } = this.glass;
        const rate = lit ? this.lamp_rate : LAMP_COOLING;
        this.lamp = ease(this.lamp, lit ? this.lamp_goal : 0, rate, elapsed);
    }

    private splash(kind: CueKind, spot: Vector, speed: number): number {
        assert(kind.length > 0, 'the sound kind is empty');
        assert(is_vector(spot), 'the position of the splash is not a valid vector');
        assert(Number.isFinite(speed), 'the speed of the splash is not finite');

        const force = speed / PLUNGE_SPEED;

        if (speed < HUSH_SPEED) return 0;

        assert(force > 0, 'the force is not positive');
        this.pond.cues.add(kind, spot, force);

        return force;
    }

    private time_hops(total: number, seconds?: number): readonly (number | undefined)[] {
        assert(total >= 0, 'the number of hops is negative');
        assert((seconds ?? 1) > 0, 'the duration of the hop is not positive');

        if (seconds === undefined) return Array.from({ length: total }, () => undefined);

        const lates = Array.from({ length: total + 1 }, (_, index) => {
            const stray = HOP_STRAY * (2 * this.random() - 1);

            return index % total === 0 ? 0 : stray;
        });

        return lates.slice(1).map((late, index) => seconds + late - at(lates, index));
    }

    private wade(mover: Mover, elapsed: number): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { boxy, goal, ground, size, spot, trace } = mover;
        const wake = this.wakes.get(mover);
        const round = size * (boxy ? CUBE_ROUND : 1);
        const velocity = scale(subtract(spot, trace), elapsed > 0 ? 1 / elapsed : 0);
        const falls = goal === null && velocity[1] < 0;
        const enters = wake !== undefined || ground !== null || falls || trace[1] < 0;
        const deep = round - Math.min(trace[1], spot[1]);
        const dips = enters && deep > (ground ? DEPTH_AWASH : DEPTH_DIP);
        mover.trace = spot;

        if (size === 0) {
            this.wakes.delete(mover);
        } else if (dips) {
            const next = wake ?? this.pond.wake(trace);
            const starts = !wake && falls;
            const from = starts ? Math.max(trace[1], round) : trace[1];
            const open = next.hole > 0;
            this.wakes.set(mover, next);

            if (starts) next.force = this.splash('plunge', spot, -velocity[1]);

            next.follow([trace[0], from, trace[2]], spot, round);
            this.drops.fling(next, { size: round, spot, velocity }, elapsed);

            if (next.hole > 0) return;
            if (open) this.splash('close', spot, next.force * PLUNGE_SPEED);
        } else if (wake) {
            wake.follow(trace, [spot[0], Math.max(spot[1], round), spot[2]], round);
            this.splash('rise', spot, velocity[1]);
            this.drops.trail({ size: round, spot, velocity });
            this.wakes.delete(mover);
        } else {
            assert(this.wakes.size <= this.movers.length, 'there are more wakes than movers');
        }
    }

    public get balls_seen(): readonly Mover[] {
        const seen = this.balls.filter(({ size }) => size > 0);
        assert(seen.length <= MEASURES.ball_total, 'the number of balls exceeds the capacity');

        return seen;
    }

    public get leaving(): number {
        const leaving = Math.max(...this.movers.map(({ remaining }) => remaining));
        assert(Number.isFinite(leaving), 'the longest remaining time is not finite');

        return leaving;
    }

    public get movers(): readonly Mover[] {
        return [...this.balls, this.cube];
    }

    public advance(elapsed: number): number {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const goal = this.slam_seconds > 0 ? this.slam_pace : this.pace_goal;
        this.pace = ease(this.pace, goal, PACE_RATE, elapsed);
        this.pace_goal = 1;
        this.slam_seconds = Math.max(0, this.slam_seconds - elapsed);
        this.shake = ease(this.shake, 0, SHAKE_RATE, elapsed);

        const paced = elapsed * this.pace;
        assert(paced >= 0, 'the paced time is negative');

        this.time += paced;
        this.pond.advance(paced);
        this.stones.advance(paced);
        this.glass.advance(paced, this.scenery);
        this.plinth.sunk = this.glass.sunk;
        this.shine(paced);

        for (const wake of this.pond.wakes) {
            if (wake.spurt === 0) continue;

            this.splash('spurt', [wake.center[0], 0, wake.center[1]], wake.spurt);
            this.drops.spurt(wake);
        }

        for (const mover of this.movers) {
            mover.advance(paced);

            if (mover.size === 0) this.going.delete(mover);

            this.follow(mover);
            this.jostle(mover, paced);
            this.wade(mover, paced);
        }

        this.drops.advance(paced, this.pond);

        return paced;
    }

    public break_glass(clock: number): void {
        assert(clock > 0, 'the time since the break is not positive');

        this.glass.pose(clock, this.scenery);
        this.lamp = Math.exp(-LAMP_COOLING * clock);
    }

    public clear(spared: readonly Mover[], finishing: readonly Mover[]): number {
        assert(spared.length < this.movers.length, 'the number of spared movers is too large');
        assert(finishing.every(({ busy }) => busy), 'a finishing mover is not busy');

        const waits = this.movers
            .filter((mover) => !finishing.includes(mover))
            .map((mover) => (spared.includes(mover) ? mover.remaining : this.see_off(mover)));

        const leaving = Math.max(...waits);
        assert(Number.isFinite(leaving), 'the longest remaining time is not finite');

        return leaving;
    }

    public clearing(barrier: Barrier): number {
        assert(barrier !== null, 'the barrier is null');

        const near = this.movers.filter(({ ahead, size, spot }) => {
            const way = Array.from({ length: WAY_PARTS + 1 }, (_, index) => {
                return mix_vector(spot, ahead, index / WAY_PARTS);
            });

            return way.some((place) => barrier.beside(place) < size + RISE_GAP) && size > 0;
        });

        const seconds = Math.max(0, ...near.map(({ remaining }) => remaining));
        assert(Number.isFinite(seconds), 'the longest remaining time is not finite');

        return seconds;
    }

    public cube_into_glass(from: number): readonly Leg[] {
        assert(from < MEASURES.stone_total, 'the stone index is out of range');

        const [x, y, z] = MEASURES.glass_center;
        const rim = [x, y + CUBE_SIZE, z] as const;
        const bottom = [x, PLINTH_TOP + CUBE_SIZE, z] as const;
        const start = add(this.standing(from, CUBE_SIZE), [REACH_CUBE, 0, 0]);
        const jump = create_throw({ from: start, to: rim, top: 3.8, turns: 1 }, () => this.smash());
        const speed = (x - start[0]) / jump.seconds;

        return [
            create_roll(HOP_SECONDS_CUBE, [REACH_CUBE, 0], [speed, 0]),
            jump,
            create_throw({ from: rim, ground: this.plinth, to: bottom, top: rim[1] }, () => {
                this.pond.press(x, z, 0.08);
                this.shake = 0.5;
            }),
        ];
    }

    public dim(glow: number, rate: number): void {
        assert(glow >= 0, 'the light level of the lamp is negative');
        assert(rate > 0, 'the rate of the lamp is not positive');

        this.lamp_goal = glow;
        this.lamp_rate = rate;
    }

    public dive(mover: Mover, from: number, to: Vector, plan: Hop = {}): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(from < MEASURES.stone_total, 'the stone index is out of range');
        assert(is_vector(to), 'the end position is not a valid vector');
        assert((plan.clearance ?? 1) > 0, 'the clearance is not positive');

        const { clearance = HOP_CLEARANCE, rests = false } = plan;
        const start = this.standing(from, BALL_SIZE);
        const leave = this.scatter(heading_of(start, to), reach_for(distance(start, to)), 0.5);
        const edge = add(start, [leave[0], 0, leave[1]]);
        const jump = create_throw({ from: edge, to, top: edge[1] + clearance });
        const pace = scale(subtract(to, edge), 1 / jump.seconds);
        const seconds = rests ? wind_up(pace) : HOP_SECONDS;

        return [create_roll(seconds, leave, [pace[0], pace[2]]), jump, this.sink(mover)];
    }

    public dunk(mover: Mover, x: number, z: number): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(Number.isFinite(x + z), 'the position is not finite');

        const [high, low] = [[x, BALL_SIZE, z] as const, [x, DEPTH_HALF, z] as const];
        const elapsed = (BALL_SIZE - DEPTH_HALF) / DUNK_PACE / DUNK_STEPS;
        const velocity = [0, -DUNK_PACE, 0] as const;
        const wake = this.pond.wake(high);
        mover.rest(low, BALL_SIZE);

        for (let step = 0; step < DUNK_STEPS; step += 1) {
            const spot = mix_vector(high, low, (step + 1) / DUNK_STEPS);
            wake.follow(mix_vector(high, low, step / DUNK_STEPS), spot, BALL_SIZE);
            wake.advance(elapsed);
            this.drops.fling(wake, { size: BALL_SIZE, spot, velocity }, elapsed);
            this.drops.advance(elapsed, this.pond);
        }
    }

    public enter(
        mover: Mover,
        index: number,
        size = BALL_SIZE,
        stride = STONE_STRIDE,
    ): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(size > 0, 'the size of the mover is not positive');
        assert(stride > 0, 'the stride is not positive');

        const reach = mover.boxy ? REACH_CUBE : REACH;
        const stone = this.standing(index, size);
        const from = add(stone, [reach - stride, 0, 0]);
        const to = add(stone, [-reach, 0, 0]);
        const top = to[1] + HOP_CLEARANCE;
        const ground = this.stones.ground(index);

        return [
            create_wait(0, () => mover.place(from, size)),
            create_throw(
                { from, ground, offset: [-reach, 0], to, top, turns: 1 },
                () => this.land(index, mover),
            ),
        ];
    }

    public fill_glass(mover: Mover): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(this.glass.whole, 'the glass is already broken');

        mover.rest_on(this.nest, BALL_SIZE);
        this.lamp = LAMP_BRIGHT;
    }

    public hop(
        mover: Mover,
        from: number,
        to: number,
        plan: Hop = {},
        gone?: () => void,
    ): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(from !== to, 'the hop starts and ends on the same stone');
        assert((plan.clearance ?? 1) > 0, 'the clearance is not positive');

        const { rests = false, seconds, size = BALL_SIZE, slow = false } = plan;
        const { steady = false, turns = 1 } = plan;
        const { boxy } = mover;
        const contact = plan.contact ?? (boxy ? HOP_SECONDS_CUBE : HOP_SECONDS);
        const loose = steady ? 0 : 1;
        const spread = loose * (boxy ? SPREAD_CUBE : 1);
        const start = this.standing(from, size);
        const end = this.standing(to, size);
        const way = heading_of(start, end);
        const reach = boxy ? REACH_CUBE : reach_for(distance(start, end));
        const leave = this.scatter(way, reach, spread * 0.5);
        const land = this.scatter(way, -reach, spread);
        const usual = HOP_CLEARANCE * (1 + loose * (0.36 * this.random() - 0.14));
        const { clearance = usual + (boxy ? 0.12 : 0) } = plan;
        const edge = add(start, [leave[0], 0, leave[1]]);
        const goal = add(end, [land[0], 0, land[1]]);
        const ground = this.stones.ground(to);

        const top = seconds === undefined
            ? Math.max(edge[1], goal[1]) + clearance
            : find_top(edge, goal, seconds - contact);

        const flight = create_throw(
            { from: edge, ground, offset: land, slow, to: goal, top, turns },
            () => this.land(to, mover),
        );

        const pace = scale(subtract(goal, edge), 1 / flight.seconds);
        const before = rests ? wind_up(pace) : contact;

        return [create_roll(before, leave, [pace[0], pace[2]], gone), flight];
    }

    public hops(mover: Mover, path: readonly number[], plan: Hop = {}): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(path.length > 0, 'the path has no stones');
        assert((plan.clearance ?? 1) > 0, 'the clearance is not positive');

        const times = this.time_hops(path.length - 1, plan.seconds);

        return path.slice(1).flatMap((to, index) => {
            const rests = index === 0 ? plan.rests : false;
            const seconds = times[index];

            return this.hop(mover, at(path, index), to, { ...plan, rests, seconds });
        });
    }

    public into_glass(from: number, plan: Hop = {}, gone?: () => void): readonly Leg[] {
        assert(from < MEASURES.stone_total, 'the stone index is out of range');
        assert((plan.clearance ?? 1) > 0, 'the clearance is not positive');

        const start = this.standing(from, BALL_SIZE);
        const center = MEASURES.glass_center;
        const way = heading_of(start, center);
        const leave = this.scatter(way, REACH_GLASS, 0.25);
        const land = scale(way, 0.035);
        const edge = add(start, [leave[0], 0, leave[1]]);
        const offset = [land[0], land[2]] as const;
        const to = this.nest.place(offset, BALL_SIZE);

        const { contact = HOP_SECONDS, seconds } = plan;
        const top = seconds === undefined ? IN_TOP : find_top(edge, to, seconds - contact);
        const flight = { from: edge, ground: this.nest, offset, to, top };

        const jump = create_throw(flight, () => {
            this.dim(LAMP_BRIGHT, 5);
            this.pond.press(center[0], center[2], 0.02);
        });

        const pace = scale(subtract(to, edge), 1 / jump.seconds);
        const before = plan.rests ? wind_up(pace) : contact;

        const roll = create_roll(before, leave, [pace[0], pace[2]], () => {
            gone?.();
            this.make_way();
        });

        return [roll, jump, create_wait(0.5)];
    }

    public is_home({ size, spot }: Mover): boolean {
        assert(size >= 0, 'the size of the mover is negative');
        assert(is_vector(spot), 'the position of the mover is not a valid vector');

        return distance(spot, MEASURES.glass_center) < 0.6;
    }

    public land(index: number, mover: Mover): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(mover.size > 0, 'the size of the mover is not positive');

        if (index >= this.glows_from) this.stones.light(index, 1);

        if (mover.boxy) this.shake = 0.25;
    }

    public leap(mover: Mover, plan: Leap, done?: () => void): readonly Leg[] {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(plan.clearance > 0, 'the clearance is not positive');
        assert(is_vector(plan.to), 'the end position is not a valid vector');

        const start = mover.standing;
        const usual = reach_for(Math.max(STONE_STRIDE, distance(start, plan.to)));
        const { clearance, ground, in_time = false, reach = usual, rests = true, to } = plan;
        const room = Math.min(usual, 0.6 * (mover.ground?.reach ?? 1));
        const way = heading_of(start, to);
        const leave = this.scatter(way, room, 0.5 * room / REACH);
        const land = this.scatter(way, -reach, plan.spread ?? 1);
        const edge = add(start, [leave[0], 0, leave[1]]);
        const goal = add(to, [land[0], 0, land[1]]);
        const others = this.movers.filter((other) => (other === mover ? false : other.size > 0));
        const resting = others.filter((other) => other.ground !== null);
        const high = Math.max(edge[1], goal[1]);
        const usually = find_seconds(edge, goal, high + clearance);
        const wound = rests ? wind_up(scale(subtract(goal, edge), 1 / usually)) : HOP_SECONDS;
        const contact = mover.ground ? wound : 0;

        const top = in_time
            ? this.rise_in_time(mover, [edge, goal], { contact, flight: usually }, resting)
            : high + this.rise_over(mover, [edge, goal], clearance, resting);

        const flight = create_throw({ from: edge, ground, offset: land, to: goal, top }, done);
        const pace = scale(subtract(goal, edge), 1 / flight.seconds);

        if (contact === 0) return [flight];

        return [create_roll(contact, leave, [pace[0], pace[2]]), flight];
    }

    public leave(mover: Mover): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');

        if (mover.size === 0) return [];
        if (mover.spot[1] < DEPTH_WET) return [this.sink(mover)];

        const start = mover.standing;
        const home = this.is_home(mover);
        const to = this.find_water(mover);
        const way = heading_of(start, to);
        const room = home ? 0 : Math.min(REACH, 0.6 * (mover.ground?.reach ?? 1));
        const leave = [way[0] * room, way[2] * room] as const;
        const edge = add(start, [leave[0], 0, leave[1]]);
        const flat = Math.hypot(to[0] - edge[0], to[2] - edge[2]);
        const over = LEAVE_CLEARANCE + LEAVE_FLAT * distance(edge, to);
        const up = home ? OUT_BASE + OUT_RISE * flat - edge[1] : over;
        const top = edge[1] + this.rise_over(mover, [edge, to], up);
        const jump = create_throw({ from: edge, to, top });
        const pace = scale(subtract(to, edge), 1 / jump.seconds);
        const legs = [jump, this.sink(mover)];

        if (home) this.dim(1, 1.8);
        if (room === 0) return legs;

        return mover.ground ? [create_roll(LEAVE_WAIT, leave, [pace[0], pace[2]]), ...legs] : legs;
    }

    public reset(): void {
        for (const mover of this.movers) {
            mover.follow([]);
            mover.hide();
        }

        this.barriers = [];
        this.beat_start = this.time;
        this.drops.clear();
        this.glass.reset();
        this.going.clear();
        this.glows_from = 0;
        this.lamp = 1;
        this.lamp_goal = 1;
        this.pace = 1;
        this.random = create_random(SEED);
        this.shake = 0;
        this.side = 1;
        this.slam_seconds = 0;
        this.stones.reset();
        this.pond.reset();
        this.wakes.clear();
    }

    public restart(spared: readonly Mover[] = [], finishing: readonly Mover[] = []): number {
        assert(spared.every(({ size }) => size > 0), 'the size of a spared mover is not positive');
        assert(finishing.every(({ size }) => size > 0), 'the size of a mover is not positive');

        const wait = Math.max(this.clear(spared, finishing), this.glass.mend());
        assert(wait >= 0, 'the wait time is negative');

        this.dim(1, 1.8);
        this.slam_seconds = 0;
        this.stones.forget();
        this.stones.trail = 0;

        return wait;
    }

    public send(mover: Mover, delay: number, legs: readonly Leg[]): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(delay >= 0, 'the delay is negative');
        assert(legs.length > 0, 'the list of legs is empty');

        mover.append([create_wait(Math.max(0, delay - mover.remaining)), ...legs]);
    }

    public send_in_time(mover: Mover, delay: number, legs: readonly Leg[]): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(delay >= 0, 'the delay is negative');
        assert(legs.length > 0, 'the list of legs is empty');

        const first = legs.findIndex(({ goal }) => goal !== null);
        assert(first >= 0, 'no leg lands on a ground');

        const part = BEAT_SECONDS / BEAT_PARTS;
        const least = Math.max(delay, mover.remaining);
        const lands = least + add_seconds(legs.slice(0, first + 1));
        const parts = (this.time - this.beat_start + lands) / part;
        const late = Math.max(0, Math.ceil(parts - BEAT_NEAR) - parts) * part;
        this.send(mover, least + late, legs);
    }

    public sink(mover: Mover): Leg {
        assert(mover.size >= 0, 'the size of the mover is negative');

        return create_plunge(SINK_SECONDS, () => mover.hide());
    }

    public slam(seconds: number, pace: number): void {
        assert(seconds > 0, 'the duration of the slam is not positive');
        assert(pace > 0, 'the pace is not positive');

        this.slam_pace = pace;
        this.slam_seconds = seconds;
    }

    public slow(pace: number): void {
        assert(pace > 0, 'the pace is not positive');

        this.pace_goal = pace;
    }

    public smash(): void {
        assert(this.glass.whole, 'the glass is already broken');

        this.dim(1, 2.4);
        this.glass.shatter();
        this.pond.cues.add('shatter', MEASURES.glass_center, 1);
        this.shake = 1.1;
        this.slam(1.5, 0.1);
    }

    public spare(): Mover {
        const mover = this.balls.find(({ busy, size }) => !busy && size === 0);
        assert(mover !== undefined, 'no ball is available');

        return mover;
    }

    public standing(index: number, size: number): Vector {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(size > 0, 'the size of the mover is not positive');

        const { x, z } = this.stones.place(index);

        return [x, MEASURES.stone_top + size, z];
    }

    public surface(mover: Mover, index: number): readonly Leg[] {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        const stone = this.standing(index, BALL_SIZE);
        const others = this.movers.filter((other) => (other === mover ? false : other.size > 0));
        const staying = others.filter((other) => !this.going.has(other));
        const leaving = others.filter((other) => this.going.has(other));

        const way = this.find_open(
            index,
            staying.flatMap(({ ahead, spot }) => [ahead, spot]),
            leaving.map(({ ahead }) => ahead),
        );

        const from = rising_to(stone, way);
        const [x, z] = this.scatter(way, -REACH, 0.5);
        const to = add(stone, [x, 0, z]);
        const ground = this.stones.ground(index);
        const top = to[1] + RISE_CLEARANCE;

        return [
            create_wait(0, () => mover.place(from, BALL_SIZE)),
            create_throw({ from, ground, offset: [x, z], to, top }, () => this.land(index, mover)),
        ];
    }
}
