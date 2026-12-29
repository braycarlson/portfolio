import { assert } from '@/assert';
import { bob, clamp, ease, glide, mix, smooth, type Sprung } from './easing';
import { MEASURES } from './measures';
import {
    add,
    at,
    is_vector,
    length,
    multiply,
    normalize,
    scale,
    subtract,
    tilt_to,
    turn_about,
    turn_vector,
    VECTOR_UP,
    VECTOR_ZERO,
    type Pair,
    type Quaternion,
    type Vector,
} from './vector';
import type { Ground } from './ground';
import type { Pond } from './pond';

const BUOYANT_SHARE = 0.3;
const DRIFT_DRAG = 0.55;
const DRIFT_RATE = 2.4;
const FLOW_SPEED = 18;
const GLIDE_SECONDS = 0.7;
const GLOW_FADE_RATE = 2.5;
const GLOW_KEEP_RATE = 1.2;
const HEAVE_DRAG = 0.2;
const HEAVE_MAX = 0.24;
const HEAVE_RATE = 9;
const INERTIA_HEAVE = 0.55;
const INERTIA_LEAN = 0.07;
const KICK_DRIFT = 0.035;
const KICK_HEAVE = 0.095;
const KICK_LEAN = 0.8;
const KICK_TIP = 0.03;
const KICK_TWIST = 0.5;
const LEAN_DRAG = 0.17;
const LEAN_MAX = 0.3;
const LEAN_PER_DEPTH = 0.36;
const LEAN_RATE = 10.5;
const LIFT_HIDDEN = -0.7;
const LIFT_SEEN = -0.62;
const LOAD_HEAVE = 0.035;
const LOAD_LEAN = 0.28;
const MOVED_MIN = 0.0005;
const PRESS_SHARE = 0.85;
const SHARE_ALONG = 0.26;
const SHARE_ASIDE = 0.55;
const SHINE_DEEP = -0.3;
const SHINE_MIN = 0.01;
const SHOVE_HEAVE = 0.4;
const SHOVE_LEAN = 2;
const SHOVE_PACE = 1.5;
const TWIST_DRAG = 0.5;
const TWIST_RATE = 2.2;
const WAKE_CROWD = 6;
const WAKE_DISTANCE = 0.42;
const WAKE_SPEED = 0.1;

export type Lit = readonly [number, number, number, number];

export interface StonePlace {
    readonly x: number;
    readonly yaw?: number;
    readonly z: number;
}

export interface Arrangement {
    readonly delay?: number;
    readonly dives?: boolean;
    readonly first?: 'x' | 'z';
    readonly seconds?: number;
    readonly stagger?: number;
}

interface Pose {
    readonly lift: number;
    readonly x: number;
    readonly yaw: number;
    readonly z: number;
}

interface Sway {
    readonly drift: readonly [Sprung, Sprung];
    readonly heave: Sprung;
    readonly lean: readonly [Sprung, Sprung];
    readonly twist: Sprung;
}

interface Stone {
    clock: number;
    coast: Pose;
    dives: boolean;
    first: 'x' | 'z' | null;
    from: Pose;
    glow: number;
    guide: StonePlace | null;
    kept: boolean;
    load: Vector;
    pose: Pose;
    seconds: number;
    sent: number;
    speed: Vector;
    spin: number;
    sway: Sway;
    to: Pose;
    wake: number;
}

export interface Slab {
    readonly center: Vector;
    readonly turn: Quaternion;
    readonly up: Vector;
}

const COAST_STILL: Pose = Object.freeze({ lift: 0, x: 0, yaw: 0, z: 0 });
const POSE_HIDDEN: Pose = Object.freeze({ lift: LIFT_HIDDEN, x: 0, yaw: 0, z: 0 });
const STILL: Sprung = Object.freeze({ speed: 0, value: 0 });

const SWAY_STILL: Sway = Object.freeze({
    drift: Object.freeze([STILL, STILL] as const),
    heave: STILL,
    lean: Object.freeze([STILL, STILL] as const),
    twist: STILL,
});

function create_stone(): Stone {
    return {
        clock: 1,
        coast: COAST_STILL,
        dives: false,
        first: null,
        from: POSE_HIDDEN,
        glow: 0,
        guide: null,
        kept: false,
        load: VECTOR_ZERO,
        pose: POSE_HIDDEN,
        seconds: 1,
        sent: 0,
        speed: VECTOR_ZERO,
        spin: 0,
        sway: SWAY_STILL,
        to: POSE_HIDDEN,
        wake: 0,
    };
}

function is_hidden({ lift }: Pose): boolean {
    assert(lift <= 0, 'the lift of the stone is greater than 0');

    return lift < LIFT_SEEN;
}

function float(share: number): number {
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

    const pace = 1 / (1 - BUOYANT_SHARE / 2);
    const start = share ** 2 / (2 * BUOYANT_SHARE);
    const moved = pace * (share < BUOYANT_SHARE ? start : share - BUOYANT_SHARE / 2);
    assert(moved < 1.001, 'the eased share is greater than 1');

    return moved;
}

function is_same(one: Pose, other: Pose): boolean {
    assert(one.lift <= 0, 'the lift of the first pose is greater than 0');
    assert(other.lift <= 0, 'the lift of the second pose is greater than 0');

    const near = Math.hypot(one.x - other.x, one.z - other.z) <= MOVED_MIN;

    return one.lift === other.lift ? near || is_hidden(one) : false;
}

function mix_pose(from: Pose, to: Pose, share: number): Pose {
    assert(Math.min(from.lift, to.lift) >= LIFT_HIDDEN, 'a lift is less than the hidden lift');
    assert(share >= 0, 'the share is negative');

    return {
        lift: mix(from.lift, to.lift, share),
        x: mix(from.x, to.x, share),
        yaw: mix(from.yaw, to.yaw, share),
        z: mix(from.z, to.z, share),
    };
}

function pose_at(stone: Stone): Pose {
    assert(stone.seconds > 0, 'the travel time of the stone is not positive');

    const { clock, dives, first, from, seconds, to } = stone;
    const share = clamp(clock / seconds, 0, 1);
    const sunk = { ...to, lift: LIFT_HIDDEN };

    if (is_hidden(from)) return mix_pose(sunk, to, float(share));
    if (is_hidden(to)) return mix_pose(from, to, float(share));

    if (!dives) {
        const early = first ? smooth(0, SHARE_ASIDE, share) : smooth(0, 1, share);
        const late = first ? smooth(SHARE_ALONG, 1, share) : early;
        const pose = mix_pose(from, to, late);

        if (first === 'z') return { ...pose, z: mix(from.z, to.z, early) };

        return { ...pose, x: mix(from.x, to.x, early) };
    }

    if (share < 0.5) {
        return mix_pose(from, { ...from, lift: LIFT_HIDDEN }, float(share * 2));
    }

    return mix_pose(sunk, to, float(share * 2 - 1));
}

function guided_pose(stone: Stone): Pose {
    assert(stone.seconds > 0, 'the travel time of the stone is not positive');

    const { coast, guide, sent } = stone;
    const pose = pose_at(stone);

    if (guide) return { lift: pose.lift, x: guide.x, yaw: guide.yaw ?? 0, z: guide.z };

    const moved = glide(sent, GLIDE_SECONDS);

    return {
        lift: clamp(pose.lift + coast.lift * moved, LIFT_HIDDEN, 0),
        x: pose.x + coast.x * moved,
        yaw: pose.yaw + coast.yaw * moved,
        z: pose.z + coast.z * moved,
    };
}

function settle(from: Sprung, limit: number): Sprung {
    assert(Number.isFinite(from.value), 'the value of the spring is not finite');
    assert(limit > 0, 'the limit is not positive');

    const value = clamp(from.value, -limit, limit);

    return value === from.value ? from : { speed: 0, value };
}

function move(from: Sprung, by: number, pace = 0): Sprung {
    assert(Number.isFinite(from.value), 'the value of the spring is not finite');
    assert(Number.isFinite(by), 'the distance is not finite');
    assert(pace >= 0, 'the pace is negative');

    return { speed: from.speed + by * pace, value: from.value + by };
}

function push(from: Sprung, speed: number): Sprung {
    assert(Number.isFinite(from.speed), 'the speed of the spring is not finite');
    assert(Number.isFinite(speed), 'the speed of the push is not finite');

    return { speed: from.speed + speed, value: from.value };
}

class Footing implements Ground {
    private readonly index: number;
    private readonly stones: Stones;

    public readonly drag = 0.24;
    public readonly rate = 5.2;
    public readonly reach = 0.34;
    public readonly rebound = 0.34;

    constructor(stones: Stones, index: number) {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(stones !== null, 'the stones are null');

        this.index = index;
        this.stones = stones;
    }

    public get up(): Vector {
        return this.stones.slab(this.index).up;
    }

    public carry(offset: Pair, weight: number): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(weight > 0, 'the weight is not positive');

        this.stones.carry(this.index, offset, weight);
    }

    public place(offset: Pair, size: number): Vector {
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(size > 0, 'the size of the mover is not positive');

        const { center, up } = this.stones.slab(this.index);
        const [x, z] = offset;
        const beside = [x, -(up[0] * x + up[2] * z) / up[1], z] as const;

        return add(add(center, beside), scale(up, MEASURES.stone_deep + size));
    }

    public strike(offset: Pair, push: Vector): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(is_vector(push), 'the push is not a valid vector');

        this.stones.strike(this.index, offset, push);
    }
}

export class Stones {
    private crowd = 0;
    private readonly footings: readonly Footing[];
    private readonly pond: Pond;
    private readonly stones = Array.from({ length: MEASURES.stone_total }, create_stone);

    public hidden: number | null = null;
    public readonly spots = new Float32Array(MEASURES.stone_total * 4);
    public total: number = MEASURES.stone_total;
    public trail = 0;
    public readonly turns = new Float32Array(MEASURES.stone_total * 4);
    public worn = 0;

    constructor(pond: Pond) {
        assert(pond.count === 0, 'the pond already contains rings');

        this.footings = this.stones.map((_, index) => new Footing(this, index));
        this.pond = pond;
    }

    private lurch(stone: Stone, before: Pose, elapsed: number): void {
        assert(elapsed > 0, 'the elapsed time is not positive');
        assert(stone.seconds > 0, 'the travel time of the stone is not positive');
        assert(before.lift <= 0, 'the previous lift is greater than 0');

        const { pose, speed, sway } = stone;

        const now = [
            (pose.x - before.x) / elapsed,
            (pose.lift - before.lift) / elapsed,
            (pose.z - before.z) / elapsed,
        ] as const;

        stone.speed = now;
        stone.spin = (pose.yaw - before.yaw) / elapsed;

        stone.sway = {
            ...sway,
            heave: push(sway.heave, (speed[1] - now[1]) * INERTIA_HEAVE),
            lean: [
                push(sway.lean[0], (now[0] - speed[0]) * INERTIA_LEAN * LEAN_RATE),
                push(sway.lean[1], (now[2] - speed[2]) * INERTIA_LEAN * LEAN_RATE),
            ],
        };
    }

    private pack(index: number): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        const { glow, pose } = at(this.stones, index);
        const { center, turn } = this.slab(index);
        const gone = index === this.hidden ? true : is_hidden(pose);
        const level = center[1] - MEASURES.stone_top + MEASURES.stone_deep;
        this.spots.set([center[0], center[2], gone ? 2 * LIFT_HIDDEN : level, glow], index * 4);
        this.turns.set(turn, index * 4);
    }

    private stir(index: number, before: Pose): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(before.lift <= 0, 'the previous lift is greater than 0');

        const stone = at(this.stones, index);
        const { pose } = stone;
        const slid = Math.hypot(pose.x - before.x, pose.z - before.z);
        const lifted = Math.abs(pose.lift - before.lift);
        const near = 1 - clamp(-pose.lift / 0.7, 0, 1);
        const force = near * length(stone.speed) / FLOW_SPEED;
        this.pond.cues.flow('stream', force);
        stone.wake += slid * 0.6 + lifted;

        if (stone.wake < WAKE_DISTANCE * Math.max(1, this.crowd / WAKE_CROWD)) return;

        stone.wake = 0;
        this.pond.press(pose.x, pose.z, 0.030 * near, index);
    }

    private sway(index: number, elapsed: number): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(elapsed > 0, 'the elapsed time is not positive');

        const stone = at(this.stones, index);
        const { load, pose, sway } = stone;
        const { drift, heave, lean, twist } = sway;
        const { height, slope_x, slope_z } = this.pond.read(pose.x, pose.z, index);
        const deep = -pose.lift * LEAN_PER_DEPTH;
        const tip_x = deep * Math.cos(index * 2.4) + slope_x - load[0] * LOAD_LEAN;
        const tip_z = deep * Math.sin(index * 2.4) + slope_z - load[2] * LOAD_LEAN;
        const level = height - load[1] * LOAD_HEAVE;

        stone.load = VECTOR_ZERO;

        stone.sway = {
            drift: [
                bob(drift[0], 0, DRIFT_RATE, elapsed, DRIFT_DRAG),
                bob(drift[1], 0, DRIFT_RATE, elapsed, DRIFT_DRAG),
            ],
            heave: settle(bob(heave, level, HEAVE_RATE, elapsed, HEAVE_DRAG), HEAVE_MAX),
            lean: [
                settle(bob(lean[0], tip_x, LEAN_RATE, elapsed, LEAN_DRAG), LEAN_MAX),
                settle(bob(lean[1], tip_z, LEAN_RATE, elapsed, LEAN_DRAG), LEAN_MAX),
            ],
            twist: bob(twist, 0, TWIST_RATE, elapsed, TWIST_DRAG),
        };
    }

    public get count(): number {
        const shown = this.stones.map(({ pose }) => !is_hidden(pose));
        const count = shown.lastIndexOf(true) + 1;
        assert(count <= MEASURES.stone_total, 'the number of stones exceeds the capacity');

        return count;
    }

    public get remaining(): number {
        const remaining = Math.max(...this.stones.map(({ clock, seconds }) => seconds - clock));
        assert(Number.isFinite(remaining), 'the remaining time is not finite');

        return Math.max(0, remaining);
    }

    public get shining(): readonly Lit[] {
        assert(this.spots.length === this.stones.length * 4, 'the stone data length is incorrect');

        return this.stones.flatMap(({ glow }, index) => {
            const { center } = this.slab(index);
            const [x, y, z] = center;
            const seen = y > SHINE_DEEP && index !== this.hidden;

            return seen && glow > SHINE_MIN ? [[x, y + MEASURES.stone_deep, z, glow] as const] : [];
        });
    }

    public get span(): readonly [number, number, number, number] {
        const shown = this.stones.map(({ pose }) => pose).filter((pose) => !is_hidden(pose));
        const reach = MEASURES.stone_half * Math.SQRT2 + HEAVE_MAX;

        if (shown.length === 0) return [0, 0, 0, 0];

        return [
            Math.min(...shown.map(({ x }) => x)) - reach,
            Math.min(...shown.map(({ z }) => z)) - reach,
            Math.max(...shown.map(({ x }) => x)) + reach,
            Math.max(...shown.map(({ z }) => z)) + reach,
        ];
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.crowd = this.stones.filter(({ speed }) => length(speed) > WAKE_SPEED).length;

        for (const [index, stone] of this.stones.entries()) {
            const before = stone.pose;
            stone.clock += elapsed;
            stone.sent += elapsed;
            stone.pose = guided_pose(stone);

            const goal = stone.kept ? this.trail : 0;
            const rate = goal > 0 ? GLOW_KEEP_RATE : GLOW_FADE_RATE;
            stone.glow = ease(stone.glow, goal, rate, elapsed);

            if (is_hidden(stone.pose)) {
                stone.sway = SWAY_STILL;
                stone.speed = VECTOR_ZERO;
                stone.spin = 0;
            } else if (elapsed > 0) {
                this.lurch(stone, before, elapsed);
                this.sway(index, elapsed);
                this.stir(index, before);
            } else {
                stone.load = VECTOR_ZERO;
            }

            this.pack(index);
        }
    }

    public arrange(places: readonly (StonePlace | null)[], plan: Arrangement = {}): void {
        assert(places.length <= MEASURES.stone_total, 'the number of places exceeds the capacity');
        assert((plan.seconds ?? 1) > 0, 'the travel time of the stone is not positive');

        this.total = places.length;

        for (const index of this.stones.keys()) this.send(index, places[index] ?? null, plan);
    }

    public carry(index: number, offset: Pair, weight: number): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(weight > 0, 'the weight is not positive');

        const stone = at(this.stones, index);
        stone.load = add(stone.load, [weight * offset[0], weight, weight * offset[1]]);
    }

    public cross(path: readonly number[], trail: number): void {
        assert(path.length > 0, 'the path has no stones');
        assert(trail > 0, 'the glow of the trail is not positive');

        this.trail = trail;

        for (const index of path) this.light(index, trail);

        this.finish();
    }

    public find(ground: Ground | null): number | null {
        assert(ground === null || ground.rate > 0, 'the rate of the ground is not positive');

        const index = this.footings.findIndex((footing) => footing === ground);

        return index < 0 ? null : index;
    }

    public finish(): void {
        for (const [index, stone] of this.stones.entries()) {
            stone.clock = stone.seconds;
            stone.coast = COAST_STILL;
            stone.guide = null;
            stone.load = VECTOR_ZERO;
            stone.pose = stone.to;
            stone.speed = VECTOR_ZERO;
            stone.spin = 0;
            stone.sway = SWAY_STILL;
            this.pack(index);
        }
    }

    public forget(): void {
        for (const stone of this.stones) stone.kept = false;
    }

    public gap(index: number, spot: Vector): number {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(is_vector(spot), 'the position is not a valid vector');

        const { stone_half, stone_top } = MEASURES;
        const { x, yaw = 0, z } = this.place(index);
        const [far, near] = [spot[0] - x, spot[2] - z];
        const across = Math.abs(far * Math.cos(yaw) + near * Math.sin(yaw)) - stone_half;
        const along = Math.abs(near * Math.cos(yaw) - far * Math.sin(yaw)) - stone_half;
        const up = Math.abs(spot[1]) - stone_top;

        return Math.hypot(Math.max(across, 0), Math.max(along, 0), Math.max(up, 0));
    }

    public glow(index: number): number {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        const { glow } = at(this.stones, index);
        assert(glow >= 0, 'the glow of the stone is negative');

        return glow;
    }

    public ground(index: number): Ground {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        return at(this.footings, index);
    }

    public guide(places: readonly StonePlace[]): void {
        assert(places.length <= MEASURES.stone_total, 'the number of places exceeds the capacity');

        for (const [index, stone] of this.stones.entries()) {
            const place = places[index] ?? null;
            const left = place ? null : stone.guide;

            if (left) {
                const { x, yaw = 0, z } = left;
                stone.coast = COAST_STILL;
                stone.from = { lift: stone.from.lift, x, yaw, z };
            }

            stone.guide = place;
        }
    }

    public light(index: number, glow: number): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(glow >= 0, 'the glow of the stone is negative');

        const stone = at(this.stones, index);
        stone.glow = glow;
        stone.kept = true;
    }

    public overlap(index: number, spot: Vector, size: number): Vector {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(is_vector(spot), 'the position of the mover is not a valid vector');
        assert(size > 0, 'the size of the mover is not positive');

        if (index === this.hidden) return VECTOR_ZERO;
        if (is_hidden(at(this.stones, index).pose)) return VECTOR_ZERO;

        const { stone_deep, stone_half } = MEASURES;
        const { center, turn } = this.slab(index);
        const back = [-turn[0], -turn[1], -turn[2], turn[3]] as const;
        const own = turn_vector(subtract(spot, center), back);

        const apart = subtract(own, [
            clamp(own[0], -stone_half, stone_half),
            clamp(own[1], -stone_deep, stone_deep),
            clamp(own[2], -stone_half, stone_half),
        ]);

        const far = length(apart);

        if (far >= size) return VECTOR_ZERO;
        if (far === 0) return turn_vector([own[0] < 0 ? -size : size, 0, 0], turn);

        return turn_vector(scale(apart, size / far - 1), turn);
    }

    public place(index: number): StonePlace {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        return at(this.stones, index).to;
    }

    public reset(): void {
        this.hidden = null;
        this.trail = 0;
        this.worn = 0;
        this.arrange([]);

        for (const stone of this.stones) {
            stone.glow = 0;
            stone.kept = false;
        }

        this.finish();
    }

    public send(index: number, place: StonePlace | null, plan: Arrangement = {}): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(!place || Number.isFinite(place.x + place.z), 'the stone position is not finite');
        assert((plan.seconds ?? 1) > 0, 'the travel time of the stone is not positive');

        const { delay = 0, dives = false, first = null, seconds = 1.6, stagger = 0 } = plan;
        const stone = at(this.stones, index);
        const goal = { lift: LIFT_HIDDEN, x: stone.pose.x, yaw: stone.pose.yaw, z: stone.pose.z };
        const seen = place ? { lift: 0, x: place.x, yaw: place.yaw ?? 0, z: place.z } : goal;
        const moved = Math.hypot(stone.pose.x - seen.x, stone.pose.z - seen.z) > MOVED_MIN;

        if (is_same(stone.to, seen)) return;

        const [x, lift, z] = stone.speed;

        stone.clock = -delay - stagger * index;
        stone.coast = { lift, x, yaw: stone.spin, z };
        stone.dives = dives && moved;
        stone.first = first;
        stone.from = stone.pose;
        stone.seconds = seconds;
        stone.sent = 0;
        stone.to = seen;
    }

    public shove(index: number, offset: Pair, by: Vector): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(is_vector(by), 'the shift is not a valid vector');

        const stone = at(this.stones, index);
        const { drift, heave, lean, twist } = stone.sway;
        const { stone_half } = MEASURES;
        const [x, y, z] = by;
        const [across, along] = offset.map((part) => clamp(part, -stone_half, stone_half));

        stone.sway = {
            drift: [move(drift[0], x, SHOVE_PACE), move(drift[1], z, SHOVE_PACE)],
            heave: settle(move(heave, y * SHOVE_HEAVE), HEAVE_MAX),
            lean: [
                settle(move(lean[0], y * SHOVE_LEAN * (across ?? 0)), LEAN_MAX),
                settle(move(lean[1], y * SHOVE_LEAN * (along ?? 0)), LEAN_MAX),
            ],
            twist,
        };

        stone.wake += Math.hypot(x, z);
        this.pack(index);
    }

    public slab(index: number): Slab {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        const { pose, sway } = at(this.stones, index);
        const { drift, heave, lean, twist } = sway;
        const level = MEASURES.stone_top - MEASURES.stone_deep + pose.lift + heave.value;
        const up = normalize([-lean[0].value, 1, -lean[1].value]);

        return {
            center: [pose.x + drift[0].value, level, pose.z + drift[1].value],
            turn: multiply(tilt_to(up), turn_about(VECTOR_UP, -pose.yaw - twist.value)),
            up,
        };
    }

    public stays(index: number): boolean {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');

        return !is_hidden(at(this.stones, index).to);
    }

    public strike(index: number, offset: Pair, hit: Vector): void {
        assert(index < MEASURES.stone_total, 'the stone index is out of range');
        assert(Number.isFinite(offset[0] + offset[1]), 'the offset is not finite');
        assert(is_vector(hit), 'the push is not a valid vector');

        const stone = at(this.stones, index);
        const { drift, heave, lean, twist } = stone.sway;
        const [x, y, z] = hit;
        const spin = (offset[0] * z - offset[1] * x) * KICK_TWIST;

        stone.sway = {
            drift: [push(drift[0], x * KICK_DRIFT), push(drift[1], z * KICK_DRIFT)],
            heave: push(heave, y * KICK_HEAVE),
            lean: [
                push(lean[0], y * offset[0] * KICK_LEAN - x * KICK_TIP),
                push(lean[1], y * offset[1] * KICK_LEAN - z * KICK_TIP),
            ],
            twist: push(twist, spin),
        };

        const { center } = this.slab(index);
        const dip = -y * KICK_HEAVE / HEAVE_RATE * PRESS_SHARE;
        this.pond.press(center[0], center[2], dip, index);
    }
}
