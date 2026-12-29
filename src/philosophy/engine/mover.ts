import { assert } from '@/assert';
import { bob, clamp, ease, mix_vector, type Sprung } from './easing';
import { GRAVITY, MEASURES } from './measures';
import {
    add,
    is_vector,
    multiply,
    QUATERNION_STILL,
    scale,
    subtract,
    tilt_to,
    turn_about,
    turn_by,
    VECTOR_ZERO,
    type Pair,
    type Quaternion,
    type Vector,
} from './vector';
import type { Ground } from './ground';

const ARC_PARTS = 24;
const BOUNCE_MIN = 0.35;
const BOUNCES_MAX = 4;
const LEGS_MAX = 256;
const LEGS_PER_FRAME_MAX = 12;
const PACE_KEPT = 0.22;
const QUARTER_TURN = Math.PI / 2;
const ROCK_DRAG = 0.24;
const ROCK_RATE = 25;
const ROLL_DOWN = 0.5;
const SPEED_KEPT = 0.9;
const SPIN_RATE = 38;
const TIP_AXIS: Vector = Object.freeze([0, 0, -1] as const);
const TIP_KEPT = 0.55;
const TIP_SHORT = 0.13;
const WATER_DRAG = 6.5;
const WATER_FALL = -2.2;

const PAIR_ZERO: Pair = Object.freeze([0, 0] as const);
const STILL: Sprung = Object.freeze({ speed: 0, value: 0 });

export interface Aim {
    readonly beside: Vector;
    readonly mover: Mover;
}

export interface Hit {
    readonly ground: Ground;
    readonly late: number;
    readonly speed: number;
}

export interface Throw {
    readonly aim?: Aim;
    readonly from: Vector;
    readonly ground?: Ground;
    readonly offset?: Pair;
    readonly slow?: boolean;
    readonly to: Vector;
    readonly top: number;
    readonly turns?: number;
}

export interface Travel {
    readonly into: Vector;
    readonly to: Vector;
}

export abstract class Leg {
    public readonly done: (() => void) | undefined;
    public readonly goal: Ground | null = null;
    public readonly passes: boolean = false;
    public readonly seconds: number;
    public readonly slow: boolean = false;
    public readonly target: Vector | null = null;

    constructor(seconds: number, done?: () => void) {
        assert(seconds >= 0, 'the duration of the leg is negative');

        this.done = done;
        this.seconds = seconds;
    }

    public begin(mover: Mover): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
    }

    public end(mover: Mover): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
    }

    public show(mover: Mover, clock: number): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(clock <= this.seconds, 'the time exceeds the duration of the leg');
    }
}

class Flight extends Leg {
    private from: Vector;
    private readonly plan: Throw;
    private tip = 0;

    public override readonly goal: Ground | null;
    public override readonly slow: boolean;
    public override readonly target: Vector;

    constructor(plan: Throw, seconds: number, done?: () => void) {
        assert(is_vector(plan.from, plan.to), 'the flight has an invalid start or end');
        assert(seconds > 0, 'the duration of the flight is not positive');

        super(seconds, done);
        this.from = plan.from;
        this.goal = plan.ground ?? null;
        this.plan = plan;
        this.slow = plan.slow ?? false;
        this.target = plan.to;
    }

    private get tip_goal(): number {
        const { ground, turns = 0 } = this.plan;
        const before = Math.round(this.tip / QUARTER_TURN);
        const goal = QUARTER_TURN * (before + turns) - (ground ? TIP_SHORT : 0);
        assert(Number.isFinite(goal), 'the final angle of the flight is not finite');

        return goal;
    }

    private goal_for(mover: Mover): Vector {
        assert(mover.size > 0, 'the size of the mover is not positive');

        const { aim, ground, offset = PAIR_ZERO, to } = this.plan;

        if (aim) return add(aim.mover.spot, aim.beside);
        if (!ground) return to;

        return ground.place(offset, mover.size + (mover.boxy ? tip_lift(TIP_SHORT) : 0));
    }

    private push_at(mover: Mover, rise: number): Vector {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(Number.isFinite(rise), 'the vertical acceleration is not finite');

        const pace = scale(subtract(this.goal_for(mover), this.from), 1 / this.seconds);

        return add(pace, [0, rise * this.seconds, 0]);
    }

    public override begin(mover: Mover): void {
        assert(mover.size > 0, 'the size of the mover is not positive');

        this.from = mover.standing;
        this.tip = mover.tip.value;
        mover.leave(this.push_at(mover, GRAVITY / 2));
    }

    public override end(mover: Mover): void {
        assert(mover.size > 0, 'the size of the mover is not positive');

        const { ground, offset = PAIR_ZERO } = this.plan;
        const push = this.push_at(mover, -GRAVITY / 2);

        if (ground) {
            mover.arrive(ground, offset, push);
        } else {
            mover.push = push;
        }
    }

    public override show(mover: Mover, clock: number): void {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(clock <= this.seconds, 'the time exceeds the duration of the flight');

        const share = clock / this.seconds;
        const rise = GRAVITY / 2 * clock * (this.seconds - clock);
        const goal = this.goal_for(mover);
        mover.spot = add(mix_vector(this.from, goal, share), [0, rise, 0]);
        const turned = this.tip_goal - this.tip;

        mover.tip = {
            speed: turned / this.seconds,
            value: this.tip + turned * share,
        };
    }
}

class Plunge extends Leg {
    private from: Vector = VECTOR_ZERO;
    private push: Vector = VECTOR_ZERO;
    private spin: Vector = VECTOR_ZERO;

    public override begin(mover: Mover): void {
        assert(mover.size > 0, 'the size of the mover is not positive');

        this.from = mover.spot;
        this.push = mover.push;
        this.spin = mover.spin;
        mover.ground = null;
    }

    public override show(mover: Mover, clock: number): void {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(clock <= this.seconds, 'the time exceeds the duration of the plunge');

        const left = Math.exp(-WATER_DRAG * clock);
        const fall = [0, WATER_FALL, 0] as const;
        const early = scale(subtract(this.push, fall), (1 - left) / WATER_DRAG);
        mover.spin = scale(this.spin, left);
        mover.spot = add(add(this.from, early), scale(fall, clock));
    }
}

class Roll extends Leg {
    private from: Pair = PAIR_ZERO;
    private pace: Pair = PAIR_ZERO;
    private readonly speed: Pair;
    private readonly to: Pair;

    public override readonly passes = true;

    constructor(seconds: number, to: Pair, speed: Pair, done?: () => void) {
        assert(seconds > 0, 'the duration of the roll is not positive');
        assert(Number.isFinite(to[0] + to[1]), 'the end position of the roll is not finite');
        assert(Number.isFinite(speed[0] + speed[1]), 'the end speed of the roll is not finite');

        super(seconds, done);
        this.speed = speed;
        this.to = to;
    }

    private move_at(axis: 0 | 1, clock: number): Sprung {
        assert(axis < 2, 'the axis index is out of range');
        assert(clock >= 0, 'the clock is negative');

        const { seconds } = this;
        const [from, to] = [this.from[axis], this.to[axis]];
        const out = this.pace[axis] * seconds;
        const into = this.speed[axis] * seconds;
        const share = clock / seconds;
        const rest = 1 - share;

        const value = from + (to - from) * share * share * (3 - 2 * share)
            + out * share * rest * rest - into * share * share * rest;
        const speed = 6 * (to - from) * share * rest
            + out * rest * (1 - 3 * share) + into * share * (3 * share - 2);

        return { speed: speed / seconds, value };
    }

    public override begin(mover: Mover): void {
        assert(mover.ground !== null, 'the mover has no ground');

        const [x, z] = mover.offset;
        this.from = [x.value, z.value];
        this.pace = [x.speed, z.speed];
    }

    public override end(mover: Mover): void {
        assert(mover.ground !== null, 'the mover has no ground');

        const { pace, speed, to } = this;
        const push = [pace[0] - speed[0], 0, pace[1] - speed[1]] as const;
        mover.ground.strike(to, scale(push, mover.weight));
    }

    public override show(mover: Mover, clock: number): void {
        assert(mover.ground !== null, 'the mover has no ground');
        assert(clock <= this.seconds, 'the time exceeds the duration of the roll');

        mover.offset = [this.move_at(0, clock), this.move_at(1, clock)];
    }
}

class Straight extends Leg {
    private from: Vector = VECTOR_ZERO;
    private push: Vector = VECTOR_ZERO;
    private readonly travel: Travel;

    constructor(seconds: number, travel: Travel, done?: () => void) {
        assert(seconds > 0, 'the duration of the travel is not positive');
        assert(is_vector(travel.into, travel.to), 'the travel has an invalid end or end velocity');

        super(seconds, done);
        this.travel = travel;
    }

    public override begin(mover: Mover): void {
        assert(mover.size > 0, 'the size of the mover is not positive');

        this.from = mover.spot;
        this.push = mover.push;
        mover.ground = null;
    }

    public override end(mover: Mover): void {
        assert(mover.size > 0, 'the size of the mover is not positive');

        mover.push = this.travel.into;
    }

    public override show(mover: Mover, clock: number): void {
        assert(mover.size > 0, 'the size of the mover is not positive');
        assert(clock <= this.seconds, 'the time exceeds the duration of the travel');

        const { into, to } = this.travel;
        const share = clock / this.seconds;
        const rest = 1 - share;
        const along = mix_vector(this.from, to, share * share * (3 - 2 * share));
        const leaving = scale(this.push, share * rest * rest * this.seconds);
        const arriving = scale(into, share * share * rest * this.seconds);
        mover.spot = subtract(add(along, leaving), arriving);
    }
}

class Wait extends Leg {}

export function create_arc(from: Vector, to: Vector, top: number): readonly Vector[] {
    assert(is_vector(from, to), 'the start or the end of the arc is not a valid vector');
    assert(top >= Math.max(from[1], to[1]), 'the top of the arc is below the start or the end');

    const rising = Math.sqrt(2 * (top - from[1]) / GRAVITY);
    const seconds = find_seconds(from, to, top);

    return Array.from({ length: ARC_PARTS + 1 }, (_, index) => {
        const share = index / ARC_PARTS;
        const late = share * seconds - rising;
        const [x, , z] = mix_vector(from, to, share);

        return [x, top - GRAVITY / 2 * late ** 2, z];
    });
}

export function create_plunge(seconds: number, done?: () => void): Leg {
    assert(seconds > 0, 'the duration of the plunge is not positive');

    return new Plunge(seconds, done);
}

export function create_roll(
    seconds: number,
    to: Pair,
    speed: Pair = PAIR_ZERO,
    done?: () => void,
): Leg {
    assert(seconds > 0, 'the duration of the roll is not positive');
    assert(Number.isFinite(to[0] + to[1]), 'the end position of the roll is not finite');
    assert(Number.isFinite(speed[0] + speed[1]), 'the end speed of the roll is not finite');

    return new Roll(seconds, to, speed, done);
}

export function create_throw(plan: Throw, done?: () => void): Leg {
    assert(plan.top >= Math.max(plan.from[1], plan.to[1]), 'the top is below the start or the end');
    assert(Number.isInteger(plan.turns ?? 0), 'the number of quarter turns is not an integer');

    return new Flight(plan, find_seconds(plan.from, plan.to, plan.top), done);
}

export function create_travel(seconds: number, travel: Travel, done?: () => void): Leg {
    assert(seconds > 0, 'the duration of the travel is not positive');
    assert(is_vector(travel.into, travel.to), 'the travel has an invalid end or end velocity');

    return new Straight(seconds, travel, done);
}

export function create_wait(seconds: number, done?: () => void): Leg {
    assert(seconds >= 0, 'the wait time is negative');

    return new Wait(seconds, done);
}

export function add_seconds(legs: readonly Leg[]): number {
    assert(legs.length > 0, 'the list of legs is empty');

    const seconds = legs.reduce((sum, leg) => sum + leg.seconds, 0);
    assert(Number.isFinite(seconds), 'the total duration is not finite');

    return seconds;
}

export function find_seconds(from: Vector, to: Vector, top: number): number {
    assert(is_vector(from, to), 'the start or the end of the throw is not a valid vector');
    assert(top >= Math.max(from[1], to[1]), 'the top of the throw is below the start or the end');

    const rising = Math.sqrt(2 * (top - from[1]) / GRAVITY);
    const seconds = rising + Math.sqrt(2 * (top - to[1]) / GRAVITY);
    assert(seconds > 0, 'the duration of the throw is not positive');

    return seconds;
}

export function find_top(from: Vector, to: Vector, seconds: number): number {
    assert(is_vector(from, to), 'the start or the end of the throw is not a valid vector');
    assert(seconds > 0, 'the duration of the throw is not positive');

    const rise = to[1] - from[1];
    const bend = GRAVITY / 2 * seconds;
    assert(Math.abs(rise) <= bend * seconds, 'the height difference is too large for the duration');

    return from[1] + (rise / seconds + bend) ** 2 / (2 * GRAVITY);
}

function tip_lift(tip: number): number {
    assert(Number.isFinite(tip), 'the tip angle is not finite');

    return MEASURES.stone_half * Math.abs(Math.sin(tip));
}

export class Mover {
    private aside: Vector = VECTOR_ZERO;
    private clock = 0;
    private late = 0;
    private legs: readonly Leg[] = [];
    private lift: Sprung = STILL;
    private started = false;

    public readonly boxy: boolean;
    public ground: Ground | null = null;
    public hits: readonly Hit[] = [];
    public offset: readonly [Sprung, Sprung] = [STILL, STILL];
    public push: Vector = VECTOR_ZERO;
    public size = 0;
    public spin: Vector = VECTOR_ZERO;
    public spot: Vector = VECTOR_ZERO;
    public tip: Sprung = STILL;
    public trace: Vector = VECTOR_ZERO;
    public turn: Quaternion = QUATERNION_STILL;
    public velocity: Vector = VECTOR_ZERO;
    public readonly weight: number;

    constructor(weight = 1, boxy = false) {
        assert(weight > 0, 'the weight is not positive');
        assert(typeof boxy === 'boolean', 'the boxy flag is not a boolean');

        this.boxy = boxy;
        this.weight = weight;
    }

    private get flat(): number {
        const flat = QUARTER_TURN * Math.round(this.tip.value / QUARTER_TURN);
        assert(Number.isFinite(flat), 'the nearest flat angle is not finite');

        return flat;
    }

    private get lean(): number {
        return this.boxy ? tip_lift(this.tip.value - this.flat) : this.lift.value;
    }

    private bounce(ground: Ground, elapsed: number): void {
        assert(ground.rebound >= 0, 'the rebound of the ground is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');

        let left = elapsed;

        for (let guard = 0; guard < BOUNCES_MAX; guard += 1) {
            const { speed, value } = this.lift;

            if (value === 0) {
                if (speed < BOUNCE_MIN) {
                    this.lift = STILL;

                    return;
                }
            }

            const falls = (speed + Math.sqrt(speed ** 2 + 2 * GRAVITY * value)) / GRAVITY;

            if (falls > left) {
                this.lift = {
                    speed: speed - GRAVITY * left,
                    value: Math.max(0, value + speed * left - GRAVITY / 2 * left ** 2),
                };

                return;
            }

            const hit = GRAVITY * falls - speed;
            const [x, z] = this.offset;
            const back = hit * ground.rebound;
            left -= falls;
            this.hits = [...this.hits, { ground, late: left, speed: hit }];
            this.lift = { speed: back, value: 0 };
            ground.strike([x.value, z.value], [0, -(hit + back) * this.weight, 0]);
        }
    }

    private roll(ground: Ground, elapsed: number): void {
        assert(ground.rate > 0, 'the rate of the ground is not positive');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { drag, rate, reach, up } = ground;

        const [x, z] = this.offset.map((from, axis) => {
            const goal = clamp(ROLL_DOWN * (axis === 0 ? up[0] : up[2]), -reach, reach);
            const { speed, value } = bob(from, goal, rate, elapsed, drag);
            const kept = clamp(value, -reach, reach);

            return { speed: kept === value ? speed : -0.3 * speed, value: kept };
        });

        this.offset = [x ?? STILL, z ?? STILL];
    }

    private stand(ground: Ground, elapsed: number): void {
        assert(ground.rate > 0, 'the rate of the ground is not positive');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const passes = this.legs[0]?.passes ?? false;

        if (this.boxy) {
            this.tip = bob(this.tip, this.flat, ROCK_RATE, elapsed, ROCK_DRAG);
        } else if (passes) {
            this.lift = STILL;
        } else {
            this.roll(ground, elapsed);
            this.bounce(ground, elapsed);
        }

        const [x, z] = this.offset;
        this.spot = this.standing;
        ground.carry([x.value, z.value], this.weight);

        if (this.boxy) return;

        const goal = [z.speed / this.size, 0, -x.speed / this.size] as const;

        this.spin = [
            ease(this.spin[0], goal[0], SPIN_RATE, elapsed),
            ease(this.spin[1], goal[1], SPIN_RATE, elapsed),
            ease(this.spin[2], goal[2], SPIN_RATE, elapsed),
        ];
    }

    private travel(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        let left = elapsed;

        for (let guard = 0; guard < LEGS_PER_FRAME_MAX; guard += 1) {
            const leg = this.legs[0];

            if (!leg) return;

            if (!this.started) {
                this.started = true;
                leg.begin(this);
            }

            this.clock += left;

            if (leg.seconds > 0) leg.show(this, Math.min(this.clock, leg.seconds));

            if (this.clock < leg.seconds) return;

            left = this.clock - leg.seconds;
            this.legs = this.legs.slice(1);
            this.clock = 0;
            this.late = left;
            this.started = false;
            leg.end(this);
            leg.done?.();
        }
    }

    public get ahead(): Vector {
        const next = this.legs.find(({ target }) => target !== null);

        return next?.target ?? this.spot;
    }

    public get busy(): boolean {
        return this.legs.length > 0;
    }

    public get falling(): boolean {
        const next = this.legs.find((leg) => leg.goal !== null || leg instanceof Plunge);

        return this.ground === null ? next instanceof Plunge : false;
    }

    public get goal(): Ground | null {
        return this.legs[0]?.goal ?? this.ground;
    }

    public get leg(): Leg | undefined {
        return this.legs[0];
    }

    public get remaining(): number {
        const total = this.legs.reduce((sum, { seconds }) => sum + seconds, 0);
        const remaining = Math.max(0, total - this.clock);
        assert(Number.isFinite(remaining), 'the remaining time is not finite');

        return remaining;
    }

    public get standing(): Vector {
        const { ground, lean, offset, size, spot } = this;

        return ground ? ground.place([offset[0].value, offset[1].value], size + lean) : spot;
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const before = this.size > 0 ? this.spot : null;
        this.hits = [];
        this.spot = subtract(this.spot, this.aside);
        this.travel(elapsed);

        if (this.size === 0) return;

        this.spot = add(this.spot, this.aside);

        if (this.ground) this.stand(this.ground, elapsed);

        if (before) {
            const moved = subtract(this.spot, before);
            this.velocity = elapsed > 0 ? scale(moved, 1 / elapsed) : this.velocity;
        }

        if (this.boxy) {
            const lean = this.ground ? tilt_to(this.ground.up) : QUATERNION_STILL;
            this.turn = multiply(lean, turn_about(TIP_AXIS, this.tip.value));
        } else {
            this.turn = turn_by(this.turn, scale(this.spin, elapsed));
        }
    }

    public append(legs: readonly Leg[]): void {
        assert(legs.length + this.legs.length <= LEGS_MAX, 'the number of legs exceeds the limit');

        this.legs = [...this.legs, ...legs];
    }

    public arrive(ground: Ground, offset: Pair, push: Vector): void {
        assert(ground.rate > 0, 'the rate of the ground is not positive');
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(is_vector(push), 'the push is not a valid vector');

        const next = this.legs.find(({ seconds }) => seconds > 0);
        const passes = next?.passes ?? false;
        const pace = Math.max(Math.hypot(push[0], push[2]), SPEED_KEPT);
        const kept = passes ? 1 : Math.min(PACE_KEPT, SPEED_KEPT / pace);
        const bounce = passes ? 0 : -push[1] * ground.rebound;
        const lost = [push[0] * (1 - kept), push[1] - bounce, push[2] * (1 - kept)] as const;
        this.ground = ground;
        this.hits = [...this.hits, { ground, late: this.late, speed: Math.max(0, -push[1]) }];
        this.lift = { speed: this.boxy ? 0 : bounce, value: 0 };

        this.offset = [
            { speed: push[0] * kept, value: offset[0] },
            { speed: push[2] * kept, value: offset[1] },
        ];

        this.push = VECTOR_ZERO;
        this.tip = { speed: this.tip.speed * TIP_KEPT, value: this.tip.value };
        ground.strike(offset, scale(lost, this.weight));
    }

    public cut(): void {
        assert(this.falling, 'the mover is not falling');

        this.legs = this.legs.slice(0, this.legs.findIndex((leg) => leg instanceof Plunge) + 1);
    }

    public drop(): void {
        this.legs = this.legs.slice(0, 1);
    }

    public follow(legs: readonly Leg[]): void {
        assert(legs.length <= LEGS_MAX, 'the number of legs exceeds the limit');

        this.clock = 0;
        this.legs = legs;
        this.started = false;
    }

    public halt(): void {
        const leg = this.legs[0];

        if (leg?.goal) {
            this.legs = [leg];
        } else {
            const [x, z] = this.offset;
            this.follow([]);

            this.offset = [
                { speed: x.speed * PACE_KEPT, value: x.value },
                { speed: z.speed * PACE_KEPT, value: z.value },
            ];
        }
    }

    public heads(ground: Ground): boolean {
        assert(ground.rate > 0, 'the rate of the ground is not positive');

        return this.legs.some(({ goal }) => goal === ground);
    }

    public hide(): void {
        this.ground = null;
        this.size = 0;
    }

    public insert(legs: readonly Leg[]): void {
        assert(!this.started, 'the current leg has already started');
        assert(legs.length + this.legs.length <= LEGS_MAX, 'the number of legs exceeds the limit');

        this.legs = [...legs, ...this.legs];
    }

    public leave(push: Vector): void {
        assert(is_vector(push), 'the push is not a valid vector');

        if (!this.ground) return;

        const [x, z] = this.offset;
        const back = [x.speed - push[0], -push[1], z.speed - push[2]] as const;
        this.ground.strike([x.value, z.value], scale(back, this.weight));
        this.ground = null;
    }

    public place(spot: Vector, size: number): void {
        assert(is_vector(spot), 'the position of the mover is not a valid vector');
        assert(size > 0, 'the size of the mover is not positive');

        this.aside = VECTOR_ZERO;
        this.ground = null;
        this.push = VECTOR_ZERO;
        this.size = size;
        this.spin = VECTOR_ZERO;
        this.spot = spot;
        this.tip = STILL;
        this.trace = spot;
        this.turn = QUATERNION_STILL;
        this.velocity = VECTOR_ZERO;
    }

    public rest(spot: Vector, size: number): void {
        assert(is_vector(spot), 'the position of the mover is not a valid vector');
        assert(size > 0, 'the size of the mover is not positive');

        this.follow([]);
        this.place(spot, size);
    }

    public rest_on(ground: Ground, size: number): void {
        assert(ground.rate > 0, 'the rate of the ground is not positive');
        assert(size > 0, 'the size of the mover is not positive');

        this.follow([]);
        this.stand_on(ground, size);
    }

    public shift(by: Vector): void {
        assert(is_vector(by), 'the shift is not a valid vector');
        assert(this.falling, 'the mover is not falling');

        this.aside = add(this.aside, by);
        this.spot = add(this.spot, by);
    }

    public stand_on(ground: Ground, size: number, offset: Pair = PAIR_ZERO): void {
        assert(ground.rate > 0, 'the rate of the ground is not positive');
        assert(size > 0, 'the size of the mover is not positive');
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');

        this.place(ground.place(offset, size), size);
        this.ground = ground;
        this.lift = STILL;
        this.offset = [{ speed: 0, value: offset[0] }, { speed: 0, value: offset[1] }];
    }
}
