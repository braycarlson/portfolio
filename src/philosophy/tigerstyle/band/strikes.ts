import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { add, at, distance, type Pair, type Vector } from '@/philosophy/engine/vector';
import { BEAT, type Place, type Reach } from './groove';
import { KIT } from './kit';
import { REACH } from './stick';
import type { Side } from '../engine/figure';

const BOUNCE_SECONDS = 0.06;
const CROSSED: Vector = Object.freeze([0.7, 10.8, 1.8] as const);
const HOVER = 0.5;
const HOVER_SECONDS = 0.3;
const OVER = 0.09;
const STROKE_SECONDS = 0.9;
const TRAVEL_SECONDS = 1.4;

export interface Strike {
    readonly bent: number;
    readonly elbow: Vector;
    readonly long: number;
    readonly roll: number;
    readonly spot: Vector;
}

export interface Stroke {
    readonly bent: number;
    readonly lift: number;
    readonly moved: number;
    readonly tipped: number;
}

type Drum = Exclude<Place, 'click'>;
type Pose = Omit<Strike, 'spot'>;
type Strikes = Readonly<Partial<Record<Place, Strike>>>;

function aim_at(name: Drum, [x, z]: Pair, held: Pose): Strike {
    assert(name.length > 0, 'the drum name is empty');
    assert(Number.isFinite(x), 'the x position of the strike is not finite');
    assert(Number.isFinite(z), 'the z position of the strike is not finite');
    assert(held.long > 0, 'the length of the stick is not positive');

    const { axis, size, top } = KIT[name];
    assert(Math.hypot(x, z) <= size, 'the strike is outside the drum');

    const low = (x * at(axis, 0) + z * at(axis, 2)) / at(axis, 1);

    return { ...held, spot: [at(top, 0) + x, at(top, 1) - low + OVER, at(top, 2) + z] };
}

function cross_at(high: number, held: Pose): Strike {
    assert(Number.isFinite(high), 'the height offset of the stick is not finite');
    assert(held.long > 0, 'the length of the stick is not positive');

    return { ...held, spot: add(CROSSED, [0, high, 0]) };
}

const STRIKES: Readonly<Record<Side, Strikes>> = Object.freeze({
    Left: Object.freeze({
        click: cross_at(-0.085, {
            bent: 6,
            elbow: [2.77, 8.48, -3.19],
            long: 1.9,
            roll: 24,
        }),
        crash: aim_at('crash', [-2.25, 0.4], {
            bent: 9,
            elbow: [3.19, 8.57, -2.95],
            long: REACH - 0.45,
            roll: 41,
        }),
        snare: aim_at('snare', [0, 0.6], {
            bent: -4,
            elbow: [3.61, 8.7, -4.3],
            long: REACH,
            roll: 30,
        }),
        tom: aim_at('tom', [0.6, -0.7], {
            bent: -13,
            elbow: [1.95, 8.72, -2.84],
            long: REACH,
            roll: 20,
        }),
    }),
    Right: Object.freeze({
        click: cross_at(0.085, {
            bent: 12,
            elbow: [-2.04, 8.65, -2.88],
            long: 1.9,
            roll: 34,
        }),
        floor: aim_at('floor', [1, 0], {
            bent: 10,
            elbow: [-0.86, 8.64, -4.41],
            long: REACH,
            roll: 17,
        }),
        ride: aim_at('ride', [1.2, 0.4], {
            bent: -2,
            elbow: [-2.35, 8.68, -3.19],
            long: REACH,
            roll: 15,
        }),
        snare: aim_at('snare', [-0.2, 0.4], {
            bent: 13,
            elbow: [-1.51, 8.5, -4.11],
            long: REACH,
            roll: 31,
        }),
    }),
});

export function read_strike(side: Side, place: Place): Strike {
    assert(side.length > 0, 'the side is empty');
    assert(place.length > 0, 'the drum name is empty');

    const strike = STRIKES[side][place];
    assert(strike !== undefined, `the ${side} hand has no strike for the ${place}`);

    return strike;
}

export function read_stroke({ from, gap, share, to }: Reach, far: number): Stroke {
    assert(from.hard > 0, 'the force of the last hit is not positive');
    assert(to.hard > 0, 'the force of the next hit is not positive');
    assert(gap > 0, 'the gap between the hits is not positive');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');
    assert(far >= 0, 'the distance between the strikes is negative');

    const seconds = gap * BEAT;
    const late = seconds * share;
    const long = Math.min(seconds, STROKE_SECONDS);
    const wound = clamp((late - seconds + long) / long, 0, 1);
    const effort = clamp(seconds * 1.25, 0, 1) * to.hard;
    const bounced = late / BOUNCE_SECONDS * Math.exp(1 - late / BOUNCE_SECONDS) * (1 - share);
    const travel = Math.min(seconds, TRAVEL_SECONDS);
    const moved = smooth(0.02, 0.95, clamp((late - seconds + travel) / travel, 0, 1));
    const waits = smooth(TRAVEL_SECONDS * 0.6, TRAVEL_SECONDS, seconds);
    const parted = smooth(0, HOVER_SECONDS, late) * smooth(0, HOVER_SECONDS, seconds - late);
    const carried = Math.min(0.5, far * 0.1) * Math.sin(Math.PI * moved);
    const wrist = Math.sin(Math.PI * wound ** 1.5);
    const fingers = Math.sin(Math.PI * wound ** 2.2);
    const stroke = {
        bent: 30 * effort * wrist,
        lift: 0.8 * effort ** 2 * Math.sin(Math.PI * wound ** 1.1)
            + Math.max(carried, HOVER * waits * parted),
        moved,
        tipped: 8 * bounced * from.hard + (6 + 14 * effort) * Math.min(1, to.hard * 2) * fingers,
    };
    assert(stroke.lift >= 0, 'the lift of the stick is negative');
    assert(stroke.tipped <= 34, 'the tipping angle of the stick is greater than 34 degrees');

    return stroke;
}

export function read_far(side: Side, { from, to }: Reach): number {
    assert(side.length > 0, 'the side is empty');
    assert(from.hard > 0, 'the force of the last hit is not positive');
    assert(to.hard > 0, 'the force of the next hit is not positive');

    const far = distance(read_strike(side, from.place).spot, read_strike(side, to.place).spot);
    assert(Number.isFinite(far), 'the distance between the strikes is not finite');

    return far;
}
