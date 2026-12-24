import {
    add,
    cross,
    distance,
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    type Pair,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { read_joint } from './joints';
import type { Cast } from '../engine/cast';
import type { Side } from '../engine/figure';

const DEGREES = 180 / Math.PI;

const LIMITS: Readonly<Record<keyof Bends, Pair>> = Object.freeze({
    aside: [-30, 20],
    bend: [5, 140],
    flex: [-45, 35],
    twist: [-95, 90],
});

export interface Bends {
    readonly aside: number;
    readonly bend: number;
    readonly flex: number;
    readonly twist: number;
}

export type Rod = readonly [Vector, Vector];

export function find_rod_gap([from, to]: Rod, [start, end]: Rod): number {
    assert(is_vector(from, to), 'a rod runs from one place to another');
    assert(is_vector(start, end), 'a rod runs from one place to another');

    let [near, far] = [from, to];

    for (let turn = 0; turn < 60; turn += 1) {
        const [one, other] = [mix_rod([near, far], 1 / 3), mix_rod([near, far], 2 / 3)];

        if (find_rod_near([start, end], one) < find_rod_near([start, end], other)) far = other;
        else near = one;
    }

    return find_rod_near([start, end], near);
}

export function find_rod_near([from, to]: Rod, place: Vector): number {
    assert(is_vector(from, to), 'a rod runs from one place to another');
    assert(is_vector(place), 'a place is somewhere');

    const along = subtract(to, from);
    const share = dot(subtract(place, from), along) / dot(along, along);

    return distance(place, mix_rod([from, to], Math.min(1, Math.max(0, share))));
}

export function list_strains(bends: Bends, slack = 0): readonly string[] {
    assert(Object.values(bends).every(Number.isFinite), 'an arm bends by an angle');
    assert(slack >= 0, 'an arm bends at least as far as is comfortable');

    return (['aside', 'bend', 'flex', 'twist'] as const).flatMap((name) => {
        const [least, most] = LIMITS[name];
        const value = bends[name];

        return value < least - slack || value > most + slack ? [`${name} ${value.toFixed(0)}`] : [];
    });
}

export function mix_rod([from, to]: Rod, share: number): Vector {
    assert(is_vector(from, to), 'a rod runs from one place to another');
    assert(share >= 0, 'a rod starts at its end');
    assert(share <= 1, 'a rod stops at its other end');

    return add(scale(from, 1 - share), scale(to, share));
}

export function read_bends(cast: Cast, prefix: string, side: Side): Bends {
    assert(cast.layout.rigs !== undefined, 'nobody is there');
    assert(typeof prefix === 'string', 'a player is told apart by a name');
    assert(side.length > 0, 'an arm is left or right');

    const [shoulder, elbow, wrist, index, middle, little] = [
        'Arm',
        'ForeArm',
        'Hand',
        'Finger21',
        'Finger31',
        'Finger51',
    ].map((name) => read_joint(cast, prefix, side + name));
    assert(shoulder !== undefined, 'an arm hangs from a shoulder');
    assert(elbow !== undefined, 'an arm has an elbow');
    assert(wrist !== undefined, 'an arm has a wrist');
    assert(index !== undefined, 'a hand has an index finger');
    assert(middle !== undefined, 'a hand has a middle finger');
    assert(little !== undefined, 'a hand has a little finger');

    const hand = side === 'Right' ? 1 : -1;
    const ahead = normalize(subtract(middle, wrist));
    const spread = subtract(index, little);
    const thumb = normalize(subtract(spread, scale(ahead, dot(spread, ahead))));
    const palm = scale(cross(thumb, ahead), hand);
    const upper = normalize(subtract(elbow, shoulder));
    const lower = normalize(subtract(wrist, elbow));
    const hinge = scale(normalize(cross(upper, lower)), hand);
    const inside = cross(lower, scale(hinge, -hand));

    return {
        aside: Math.atan2(-dot(lower, thumb), dot(lower, ahead)) * DEGREES,
        bend: Math.acos(Math.min(1, Math.max(-1, dot(upper, lower)))) * DEGREES,
        flex: Math.atan2(-dot(lower, palm), dot(lower, ahead)) * DEGREES,
        twist: Math.atan2(dot(palm, inside), -dot(palm, hinge)) * DEGREES,
    };
}
