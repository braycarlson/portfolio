import { bob, ease, spring, type Sprung } from '@/explainers/engine/easing';
import { BALL_SIZE } from '@/explainers/engine/measures';
import {
    add,
    at,
    is_vector,
    multiply,
    scale,
    turn_about,
    VECTOR_UP,
    type Pair,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Bound } from '@/explainers/engine/bounds';
import type { Uniforms } from '@/explainers/engine/gpu';
import type { Barrier, Ground } from '@/explainers/engine/ground';
import type { Mover } from '@/explainers/engine/mover';
import type { Pond } from '@/explainers/engine/pond';
import type { Random } from '@/explainers/engine/random';

const CENTER_X = 9.4;
const DEPTH_DOWN = -4.6;
const DEPTH_GONE = -2.2;
const DEPTH_SEEN = -2;
const FLOW_SPEED = 3;
const HOLE_SIZE = 0.72;
const KICK_LEVEL = 0.10;
const KICK_TILT = 0.028;
const LEVEL_EMPTY = 0.62;
const LEVEL_PER_BALL = 0.072;
const LEVEL_RATE = 4.4;
const RIPPLE_MIN = 0.004;
const SINK_PULL = 1.5;
const SINK_SECONDS = 2.6;
const TILT_PER_BALL = 0.016;
const TILT_SINKING = 0.15;

export const RAFT = Object.freeze({
    raft_half: Object.freeze([3.25, 0.35, 2.2] as const),
    seat_stride: 2.2,
});

const HALF = RAFT.raft_half;
const STRIDE = RAFT.seat_stride;
const PILE = Math.sqrt((2 * BALL_SIZE) ** 2 - STRIDE ** 2 / 2);

const SEATS = Object.freeze([
    [STRIDE, 0, -STRIDE / 2],
    [STRIDE, 0, STRIDE / 2],
    [0, 0, -STRIDE / 2],
    [0, 0, STRIDE / 2],
    [-STRIDE, 0, -STRIDE / 2],
    [-STRIDE, 0, STRIDE / 2],
    [STRIDE / 2, PILE, 0],
    [-STRIDE / 2, PILE, 0],
] as const);

interface Rider {
    readonly ball: Mover;
    readonly seat: number;
}

type Axes = readonly [Vector, Vector, Vector];

class Seat implements Ground {
    private readonly index: number;
    private readonly raft: Raft;

    public readonly drag = 0.34;
    public readonly rate = 7;
    public readonly reach = 0.07;
    public readonly rebound = 0.24;

    constructor(raft: Raft, index: number) {
        assert(raft !== null, 'a seat is on a raft');
        assert(index < SEATS.length, 'there is no such seat');

        this.index = index;
        this.raft = raft;
    }

    public get up(): Vector {
        return this.raft.has_seats ? VECTOR_UP : this.raft.up;
    }

    public carry(offset: Pair, weight: number): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'a rider sits somewhere');
        assert(weight > 0, 'a rider weighs something');
    }

    public place(offset: Pair, size: number): Vector {
        assert(Number.isFinite(offset[0] + offset[1]), 'a rider sits somewhere');
        assert(size > 0, 'a rider can be seen');

        return this.raft.spot_of(this.index, offset, size);
    }

    public strike(offset: Pair, push: Vector): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'a rider lands somewhere');
        assert(is_vector(push), 'a rider lands with some push');

        this.raft.strike(this.index, push);
    }
}

export class Raft implements Barrier {
    private clock = 0;
    private hits: readonly Vector[] = [];
    private lean: Sprung = { speed: 0, value: 0 };
    private level: Sprung = { speed: 0, value: DEPTH_DOWN };
    private riders: readonly Rider[] = [];
    private roll: Sprung = { speed: 0, value: 0 };
    private seated = false;
    private readonly seats = SEATS.map((_, index) => new Seat(this, index));
    private state: 'afloat' | 'down' | 'sinking' = 'down';

    private get axes(): Axes {
        const lean = this.lean.value;
        const roll = this.roll.value;

        return [
            [Math.cos(lean), Math.sin(lean), 0],
            [-Math.sin(lean) * Math.cos(roll), Math.cos(lean) * Math.cos(roll), Math.sin(roll)],
            [Math.sin(lean) * Math.sin(roll), -Math.cos(lean) * Math.sin(roll), Math.cos(roll)],
        ];
    }

    private get lean_goal(): number {
        const goal = -TILT_PER_BALL * this.riders.reduce((sum, { seat }) => {
            return sum + at(SEATS, seat)[0];
        }, 0);

        assert(Math.abs(goal) < 1, 'the raft would tip over');

        return goal;
    }

    private get roll_goal(): number {
        const goal = TILT_PER_BALL * this.riders.reduce((sum, { seat }) => {
            return sum + at(SEATS, seat)[2];
        }, 0);

        assert(Math.abs(goal) < 1, 'the raft would tip over');

        return goal;
    }

    private float(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        const goal = this.level_for(this.riders.length);
        this.level = bob(this.level, goal, LEVEL_RATE, elapsed);
        this.lean = bob(this.lean, this.lean_goal, LEVEL_RATE, elapsed);
        this.roll = bob(this.roll, this.roll_goal, LEVEL_RATE, elapsed);
    }

    private founder(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        this.clock += elapsed;
        const speed = ease(this.level.speed, -0.35 - SINK_PULL * this.clock, 5, elapsed);
        this.level = { speed, value: this.level.value + speed * elapsed };
        this.lean = spring(this.lean, -TILT_SINKING, 1.6, elapsed);
        this.roll = spring(this.roll, TILT_SINKING * 0.4, 1.6, elapsed);

        if (this.level.value < DEPTH_DOWN) this.drop();
    }

    private level_for(riders: number): number {
        assert(riders >= 0, 'the riders are counted from zero');

        const level = LEVEL_EMPTY - HALF[1] - LEVEL_PER_BALL * riders;
        assert(Number.isFinite(level), 'the raft floats at some height');

        return level;
    }

    private stir(moved: number, pond: Pond, random: Random): void {
        assert(moved >= 0, 'the raft moves by some distance');
        assert(pond !== null, 'a raft floats on water');
        assert(typeof random === 'function', 'the water needs a source of chance');

        if (moved < RIPPLE_MIN) return;
        if (this.level.value < -HALF[1] - 2) return;

        const along = random() < 0.5;
        const side = random() < 0.5 ? -1 : 1;
        const share = random() * 2 - 1;
        const x = along ? share * HALF[0] : side * (HALF[0] + 0.2);
        const z = along ? side * (HALF[2] + 0.2) : share * HALF[2];
        pond.ripple(CENTER_X + x, z, 0.45, Math.min(moved * 0.9, 0.035));
    }

    public get afloat(): boolean {
        return this.state === 'afloat';
    }

    public get bounds(): readonly Bound[] {
        const lean = turn_about([0, 0, 1], this.lean.value);
        const roll = turn_about([1, 0, 0], this.roll.value);
        const spot = [CENTER_X, this.level.value, 0] as const;

        if (this.level.value < DEPTH_SEEN) return [];

        return [{ airy: false, index: 0, size: HALF, spot, turn: multiply(lean, roll) }];
    }

    public get crew(): readonly Mover[] {
        return this.riders.map(({ ball }) => ball);
    }

    public get has_seats(): boolean {
        return this.seated;
    }

    public get is_down(): boolean {
        return this.state === 'down';
    }

    public get sink_seconds(): number {
        if (this.state === 'afloat') return SINK_SECONDS;
        if (this.state === 'down') return 0;

        const left = Math.max(0, SINK_SECONDS - this.clock);
        assert(left <= SINK_SECONDS, 'the raft sinks for too long');

        return left;
    }

    public get uniforms(): Uniforms {
        return {
            u_raft: [CENTER_X, this.level.value, 0, this.seated ? HOLE_SIZE : 0],
            u_raft_basis: this.axes.flat(),
        };
    }

    public get up(): Vector {
        return this.axes[1];
    }

    public advance(elapsed: number, pond: Pond, random: Random): void {
        assert(elapsed >= 0, 'time ran backwards');
        assert(pond !== null, 'a raft floats on water');
        assert(typeof random === 'function', 'the water needs a source of chance');

        if (this.state === 'down') return;

        const before = this.level.value;

        if (this.state === 'sinking') {
            this.founder(elapsed);
        } else {
            this.float(elapsed);
        }

        for (const { ball } of this.riders) {
            ball.spot = ball.standing;

            if (ball.spot[1] < -2 * BALL_SIZE) ball.hide();
        }

        for (const [x, strength, z] of this.hits) pond.press(CENTER_X + x, z, strength);

        const deep = Math.min(0, this.level.value) / DEPTH_GONE;
        const force = Math.max(0, 1 - deep) * Math.abs(this.level.speed) / FLOW_SPEED;
        pond.cues.flow('stream', force);
        this.hits = [];
        this.riders = this.riders.filter(({ ball }) => ball.size > 0);
        this.stir(Math.abs(this.level.value - before), pond, random);
    }

    public beside(spot: Vector): number {
        assert(is_vector(spot), 'the raft is some way from a spot');

        const [across, , along] = HALF;
        const aside = Math.max(Math.abs(spot[0] - CENTER_X) - across, 0);
        const far = Math.hypot(aside, Math.max(Math.abs(spot[2]) - along, 0));
        assert(far >= 0, 'nothing is closer to the raft than its edge');

        return far;
    }

    public carries(ground: Ground | null): boolean {
        assert(ground === null || ground.rate > 0, 'the ground can not hold anything');

        return this.seats.some((seat) => seat === ground);
    }

    public distance(spot: Vector): number {
        assert(is_vector(spot), 'the raft is some way from a spot');

        if (this.level.value < DEPTH_GONE) return Infinity;

        const top = this.level.value + HALF[1];
        const far = Math.hypot(this.beside(spot), Math.max(spot[1] - top, 0));
        assert(far >= 0, 'nothing is closer to the raft than its deck');

        return far;
    }

    public drop(): void {
        this.level = { speed: 0, value: DEPTH_DOWN };
        this.riders = [];
        this.state = 'down';
    }

    public raise(seated: boolean): void {
        assert(this.is_down, 'the last raft is still in the way');
        assert(this.riders.length === 0, 'someone is still on the last raft');

        this.lean = { speed: 0, value: 0 };
        this.level = { speed: 0, value: -HALF[1] - 0.1 };
        this.roll = { speed: 0, value: 0 };
        this.seated = seated;
        this.state = 'afloat';
    }

    public release(seat: number): Mover {
        assert(seat < SEATS.length, 'there is no such seat');

        const rider = this.riders.find((candidate) => candidate.seat === seat);
        assert(rider !== undefined, 'nobody sits there');
        this.riders = this.riders.filter((candidate) => candidate !== rider);

        return rider.ball;
    }

    public seat(index: number): Ground {
        assert(index < SEATS.length, 'there is no such seat');

        return at(this.seats, index);
    }

    public settle(): void {
        this.level = { speed: 0, value: this.level_for(this.riders.length) };
        this.lean = { speed: 0, value: this.lean_goal };
        this.roll = { speed: 0, value: this.roll_goal };

        for (const { ball } of this.riders) ball.spot = ball.standing;
    }

    public sink(): void {
        if (this.state !== 'afloat') return;

        this.clock = 0;
        this.state = 'sinking';
    }

    public spot_of(seat: number, offset: Pair, size: number): Vector {
        assert(seat < SEATS.length, 'there is no such seat');
        assert(Number.isFinite(offset[0] + offset[1]), 'a rider sits somewhere');
        assert(size > 0, 'a rider can be seen');

        const [x, y, z] = at(SEATS, seat);
        const [right, up, front] = this.axes;
        const aside = Math.hypot(offset[0], offset[1]);
        const deep = this.seated ? Math.max(HOLE_SIZE - aside, 0) : 0;
        const tall = HALF[1] + Math.sqrt(Math.max(size ** 2 - deep ** 2, 0)) + y;
        const base = add(scale(up, tall), [CENTER_X, this.level.value, 0]);
        const beside = add(scale(right, x + offset[0]), scale(front, z + offset[1]));
        const spot = add(base, beside);
        assert(is_vector(spot), 'a seat is a spot');

        return spot;
    }

    public strike(seat: number, push: Vector): void {
        assert(seat < SEATS.length, 'there is no such seat');
        assert(is_vector(push), 'a rider lands with some push');

        if (this.state !== 'afloat') return;

        const [x, , z] = at(SEATS, seat);
        const fall = push[1];
        this.lean = { ...this.lean, speed: this.lean.speed + KICK_TILT * fall * x };
        this.level = { ...this.level, speed: this.level.speed + KICK_LEVEL * fall };
        this.roll = { ...this.roll, speed: this.roll.speed - KICK_TILT * fall * z };
        this.hits = [...this.hits, [x * 1.4, -0.010 * fall, z * 1.7]];
    }

    public take(ball: Mover, seat: number): void {
        assert(!this.is_down, 'there is no raft to come aboard');
        assert(ball.size > 0, 'whoever comes aboard can be seen');
        assert(seat < SEATS.length, 'there is no such seat');
        assert(this.riders.every((rider) => rider.seat !== seat), 'the seat is taken');

        this.riders = [...this.riders, { ball, seat }];
    }

    public target(seat: number): Vector {
        assert(seat < SEATS.length, 'there is no such seat');

        const rise = this.level_for(this.riders.length) - this.level.value;

        return add(this.spot_of(seat, [0, 0], BALL_SIZE), [0, rise, 0]);
    }
}
