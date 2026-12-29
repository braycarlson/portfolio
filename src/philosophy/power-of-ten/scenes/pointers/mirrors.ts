import { assert } from '@/assert';
import { bound_beam, type Bound } from '@/philosophy/engine/bounds';
import { bob, mix, smooth, type Sprung } from '@/philosophy/engine/easing';
import { MEASURES } from '@/philosophy/engine/measures';
import { Soak } from '@/philosophy/engine/soak';
import {
    add,
    at,
    dot,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    tilt_to,
    turn_vector,
    type Pair,
    type Quaternion,
    type Vector,
} from '@/philosophy/engine/vector';
import type { Uniforms } from '@/philosophy/engine/gpu';
import type { Pond } from '@/philosophy/engine/pond';
import type { Random } from '@/philosophy/engine/random';

export const BEAM_LONG = 40;
export const BEAM_SOFT = 0.015;
export const BEAM_SOFTENS = 0.012;
export const BEAM_TOTAL = 5;
export const HOLE_NEAR = 0.96;
export const HOLE_SOFTENS = 0.075;
export const LIGHT_HEIGHT = MEASURES.glass_center[1];
export const MIRROR_RIM = 0.075;
export const MIRROR_SIZE = 1.2;
export const MIRROR_TOTAL = 4;
export const SHADE_SOFT = 0.02;

const BEAM_EDGE = 0.05;
const BEAM_WIDENS = 0.012;
const DEPTH_DOWN = LIGHT_HEIGHT + MIRROR_SIZE + 0.4;
const FACING_LEAST = 0.05;
const FAR_SHARE = 1.5;
const FLOW_SPEED = 4;
const FLOW_TURN = 5;
const KNOCK_LEAN = 0.52;
const KNOCK_TURN = 2.6;
const LEAN_DRAG = 0.13;
const LEAN_RATE = 5.2;
const LEAN_SHARE = 0.4;
const MOVED_MIN = 0.002;
const NEAR_SHARE = 0.4;
const RISE_SECONDS = 2.2;
const SETTLED_SECONDS = 9;
const TURN_DRAG = 0.62;
const TURN_RATE = 2.6;

export interface Goal {
    readonly size: number;
    readonly spot: Vector;
}

export interface Opening {
    readonly size: number;
    readonly spot: Vector;
}

function widen_from({ size, spot }: Opening): number {
    assert(size > 0, 'the size of the opening is not positive');
    assert(spot[0] < MEASURES.glass_center[0], 'the opening is not left of the glass center');

    return (size + 0.12) / (MEASURES.glass_center[0] - spot[0]);
}

export function measure_mirrors({ size, spot }: Opening, first: Vector) {
    assert(size > 0, 'the size of the opening is not positive');
    assert(is_vector(spot, first), 'the opening or the first mirror is not a valid vector');

    return Object.freeze({
        beam_edge: BEAM_EDGE,
        beam_far: MEASURES.glass_center[0] - first[0],
        beam_long: BEAM_LONG,
        beam_soft: BEAM_SOFT,
        beam_softens: BEAM_SOFTENS,
        beam_total: BEAM_TOTAL,
        beam_widens: BEAM_WIDENS,
        hole_near: HOLE_NEAR,
        hole_size: size,
        hole_softens: HOLE_SOFTENS,
        hole_spot: spot,
        hole_widens: widen_from({ size, spot }),
        mirror_rim: MIRROR_RIM,
        mirror_size: MIRROR_SIZE,
        mirror_total: MIRROR_TOTAL,
        shade_soft: SHADE_SOFT,
        wall_total: 1,
    });
}

export function aim_between(from: Vector, spot: Vector, to: Vector): Vector {
    assert(is_vector(from, spot, to), 'a position is not a valid vector');

    const back = normalize(subtract(from, spot));
    const ahead = normalize(subtract(to, spot));

    return normalize(add(back, ahead));
}

export function turn_aside(facing: Vector, degrees: number): Vector {
    assert(is_vector(facing), 'the mirror direction is not a valid vector');
    assert(Math.abs(degrees) < 180, 'the angle is not between -180 and 180 degrees');

    const angle = degrees * Math.PI / 180;
    const [x, y, z] = facing;

    return [
        x * Math.cos(angle) - z * Math.sin(angle),
        y,
        x * Math.sin(angle) + z * Math.cos(angle),
    ];
}

function rest(value: number): Sprung {
    assert(Number.isFinite(value), 'the angle is not finite');

    return { speed: 0, value };
}

function angles_of(facing: Vector): { readonly tip: number; readonly turn: number } {
    assert(Math.abs(length(facing) - 1) < 0.01, 'the mirror direction is not a unit vector');

    const [x, y, z] = facing;

    return { tip: Math.asin(y), turn: Math.atan2(z, x) };
}

export class Mirror {
    private clock = SETTLED_SECONDS;
    private from = DEPTH_DOWN;
    private goal: Vector;
    private lean: readonly [Sprung, Sprung] = [rest(0), rest(0)];
    private rate = TURN_RATE;
    private tip: Sprung;
    private to = DEPTH_DOWN;
    private turn: Sprung;

    public readonly base: Vector;
    public readonly soak = new Soak();

    constructor(base: Vector, facing: Vector) {
        assert(is_vector(base), 'the mirror position is not a valid vector');
        assert(Math.abs(length(facing) - 1) < 0.01, 'the mirror direction is not a unit vector');

        const { tip, turn } = angles_of(facing);
        this.base = base;
        this.goal = facing;
        this.tip = rest(tip);
        this.turn = rest(turn);
    }

    public get center(): Vector {
        const [x, y, z] = this.base;
        const head = turn_vector([0, y, 0], this.stand);

        return add([x, -this.sunk, z], head);
    }

    public get normal(): Vector {
        const tip = this.tip.value;
        const turn = this.turn.value;
        assert(Math.abs(tip) < 1.5, 'the tip angle is not between -1.5 and 1.5');

        const own = [Math.cos(tip) * Math.cos(turn), Math.sin(tip), Math.cos(tip) * Math.sin(turn)];

        return turn_vector([at(own, 0), at(own, 1), at(own, 2)], this.stand);
    }

    public get stand(): Quaternion {
        const [x, z] = this.lean;

        return tilt_to(normalize([x.value, 1, z.value]));
    }

    public get sunk(): number {
        return mix(this.from, this.to, smooth(0, RISE_SECONDS, this.clock));
    }

    public get up(): boolean {
        return this.sunk < DEPTH_DOWN - 0.01;
    }

    public advance(elapsed: number, pond: Pond, random: Random): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(pond !== null, 'the pond is null');
        assert(typeof random === 'function', 'the random source is not a function');

        const { tip, turn } = angles_of(this.goal);
        const round = 2 * Math.PI * Math.round((this.turn.value - turn) / (2 * Math.PI));
        const before = this.sunk;
        const [x, , z] = this.base;
        const swell = pond.read(x, z);
        const goals: Pair = [-swell.slope_x * LEAN_SHARE, -swell.slope_z * LEAN_SHARE];
        this.clock += elapsed;

        this.lean = [
            bob(this.lean[0], goals[0], LEAN_RATE, elapsed, LEAN_DRAG),
            bob(this.lean[1], goals[1], LEAN_RATE, elapsed, LEAN_DRAG),
        ];

        this.tip = bob(this.tip, tip, this.rate, elapsed, TURN_DRAG);
        this.turn = bob(this.turn, turn + round, this.rate, elapsed, TURN_DRAG);
        const moved = Math.abs(this.sunk - before);

        if (this.up) {
            this.soak.dry(elapsed);
        } else {
            this.soak.reset(true);

            return;
        }

        const [aside, along] = [random() - 0.5, random() - 0.5];
        const force = elapsed > 0 ? moved / elapsed / FLOW_SPEED : 0;
        pond.cues.flow('grind', force + Math.abs(this.turn.speed) / FLOW_TURN);
        pond.cues.flow('stream', force);

        if (moved > MOVED_MIN) {
            pond.ripple(x + aside, z + along, 0.42, -Math.min(moved * 0.7, 0.03));
        } else {
            const spot = [x + 1.8 * aside, z + 1.8 * along] as const;
            this.soak.drip(elapsed, spot, pond, random);
        }
    }

    public bound(index: number): Bound {
        assert(index >= 0, 'the mirror index is negative');
        assert(this.up, 'the mirror is not up');

        const wide = MIRROR_SIZE + MIRROR_RIM + 0.01;
        const [x, y, z] = this.base;
        const tall = (y + wide + MEASURES.stone_deep) / 2;
        const { stand } = this;
        const middle = turn_vector([0, tall - MEASURES.stone_deep, 0], stand);

        return {
            airy: false,
            index,
            size: [wide, tall, wide],
            spot: add([x, -this.sunk, z], middle),
            turn: stand,
        };
    }

    public face(facing: Vector, rate = TURN_RATE): void {
        assert(Math.abs(length(facing) - 1) < 0.01, 'the mirror direction is not a unit vector');
        assert(rate > 0, 'the turn rate is not positive');

        this.goal = facing;
        this.rate = rate;
    }

    public knock(facing: Vector, rate: number): void {
        assert(Math.abs(length(facing) - 1) < 0.01, 'the mirror direction is not a unit vector');
        assert(rate > 0, 'the turn rate is not positive');

        const { turn } = angles_of(facing);
        const way = Math.sign(Math.sin(turn - this.turn.value));
        const [x, z] = this.lean;
        this.face(facing, rate);

        this.lean = [
            { ...x, speed: x.speed + facing[0] * KNOCK_LEAN },
            { ...z, speed: z.speed + facing[2] * KNOCK_LEAN },
        ];

        this.turn = { ...this.turn, speed: this.turn.speed + way * KNOCK_TURN };
    }

    public move(up: boolean, delay = 0): void {
        assert(delay >= 0, 'the delay is negative');

        const goal = up ? 0 : DEPTH_DOWN;

        if (this.to === goal) return;

        this.from = this.sunk;
        this.clock = -delay;
        this.to = goal;
    }

    public set(up: boolean, facing: Vector): void {
        assert(is_vector(facing), 'the mirror direction is not a valid vector');

        const { tip, turn } = angles_of(facing);
        this.move(up);
        this.face(facing);
        this.clock = SETTLED_SECONDS;
        this.lean = [rest(0), rest(0)];
        this.soak.reset(!up);
        this.tip = rest(tip);
        this.turn = rest(turn);
    }
}

export function bound_light(mirrors: readonly Mirror[], opening: Opening): readonly Bound[] {
    assert(mirrors.length > 0, 'the list of mirrors is empty');
    assert(opening.size > 0, 'the size of the opening is not positive');

    const beams = trace_ways(mirrors).map((way, index) => {
        const from = index === 0 ? opening.spot : at(mirrors, index - 1).center;

        const wide = index === 0
            ? opening.size + BEAM_EDGE + BEAM_LONG * widen_from(opening)
            : MIRROR_SIZE + BEAM_EDGE + BEAM_LONG * BEAM_WIDENS;

        return bound_beam(from, way, BEAM_LONG, wide);
    });

    return [
        ...mirrors.flatMap((mirror, index) => mirror.up ? [mirror.bound(index + 1)] : []),
        ...beams,
    ];
}

export function trace_ways(mirrors: readonly Mirror[]): readonly Vector[] {
    assert(mirrors.length <= MIRROR_TOTAL, 'there are too many mirrors');
    assert(mirrors.length < BEAM_TOTAL, 'there are too many mirrors for the beams');

    const first = normalize(subtract(at(mirrors, 0).base, MEASURES.glass_center));
    const ways: Vector[] = [first];

    for (const { normal, up } of mirrors) {
        const way = at(ways, ways.length - 1);
        const facing = dot(way, normal);

        if (!up) break;
        if (facing > -FACING_LEAST) break;

        ways.push(subtract(way, scale(normal, 2 * facing)));
    }

    return ways;
}

export function pack_rows(rows: readonly (readonly number[])[], total: number): Float32Array {
    assert(rows.length <= total, 'there are too many rows');
    assert(rows.every((row) => row.length === 4), 'a row does not have 4 values');

    const packed = new Float32Array(total * 4);
    packed.set(rows.flat());

    return packed;
}

function reach(from: Vector, way: Vector, { size, spot }: Goal): number {
    assert(is_vector(from, way), 'the position or the direction is not a valid vector');
    assert(is_vector(spot), 'the goal position is not a valid vector');
    assert(size > 0, 'the size of the goal is not positive');

    const across = subtract(spot, from);
    const along = dot(across, way);
    const beside = length(subtract(across, scale(way, along)));
    const share = along > 0 ? 1 - smooth(NEAR_SHARE * size, FAR_SHARE * size, beside) : 0;
    assert(share >= 0, 'the share is negative');

    return share;
}

export function find_arrival(mirrors: readonly Mirror[], goal: Goal): number {
    assert(mirrors.length > 0, 'the list of mirrors is empty');
    assert(goal.size > 0, 'the size of the goal is not positive');

    const ways = trace_ways(mirrors).slice(1);

    const shares = ways.map((way, index) => {
        const last = index === ways.length - 1;
        const next = last ? goal : { size: MIRROR_SIZE, spot: at(mirrors, index + 1).center };

        return reach(at(mirrors, index).center, way, next);
    });

    const arrival = shares.length > 0 ? Math.min(...shares) : 0;
    assert(arrival <= 1, 'the share of arriving light is greater than 1');

    return arrival;
}

export function describe_light(mirrors: readonly Mirror[]): Uniforms {
    assert(mirrors.length > 0, 'the list of mirrors is empty');

    const ways = trace_ways(mirrors);
    const centers = mirrors.map(({ center, up }) => [...center, up ? 1 : 0]);
    const normals = mirrors.map(({ normal }) => [...normal, 0]);

    return {
        u_beam_count: ways.length,
        u_beam_ways: pack_rows(ways.map((way) => [...way, 0]), BEAM_TOTAL),
        u_mirror_faces: pack_rows(normals, MIRROR_TOTAL),
        u_mirror_stands: pack_rows(mirrors.map(({ stand }) => stand), MIRROR_TOTAL),
        u_mirrors: pack_rows(centers, MIRROR_TOTAL),
    };
}
