import { assert } from '@/assert';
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
} from '@/philosophy/engine/vector';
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
    assert(is_vector(from, to), 'an end of the rod is not a valid vector');
    assert(is_vector(start, end), 'an end of the second rod is not a valid vector');

    let [near, far] = [from, to];

    for (let turn = 0; turn < 60; turn += 1) {
        const [one, other] = [mix_rod([near, far], 1 / 3), mix_rod([near, far], 2 / 3)];

        if (find_rod_near([start, end], one) < find_rod_near([start, end], other)) far = other;
        else near = one;
    }

    return find_rod_near([start, end], near);
}

export function find_rod_near([from, to]: Rod, place: Vector): number {
    assert(is_vector(from, to), 'an end of the rod is not a valid vector');
    assert(is_vector(place), 'the position is not a valid vector');

    const along = subtract(to, from);
    const share = dot(subtract(place, from), along) / dot(along, along);

    return distance(place, mix_rod([from, to], Math.min(1, Math.max(0, share))));
}

export function list_strains(bends: Bends, slack = 0): readonly string[] {
    assert(Object.values(bends).every(Number.isFinite), 'an angle of the arm is not finite');
    assert(slack >= 0, 'the slack of the joint limits is negative');

    return (['aside', 'bend', 'flex', 'twist'] as const).flatMap((name) => {
        const [least, most] = LIMITS[name];
        const value = bends[name];

        return value < least - slack || value > most + slack ? [`${name} ${value.toFixed(0)}`] : [];
    });
}

export function mix_rod([from, to]: Rod, share: number): Vector {
    assert(is_vector(from, to), 'an end of the rod is not a valid vector');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

    return add(scale(from, 1 - share), scale(to, share));
}

export function read_bends(cast: Cast, prefix: string, side: Side): Bends {
    assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
    assert(typeof prefix === 'string', 'the prefix is not a string');
    assert(side.length > 0, 'the side is empty');

    const [shoulder, elbow, wrist, index, middle, little] = [
        'Arm',
        'ForeArm',
        'Hand',
        'Finger21',
        'Finger31',
        'Finger51',
    ].map((name) => read_joint(cast, prefix, side + name));
    assert(shoulder !== undefined, 'the position of the shoulder is missing');
    assert(elbow !== undefined, 'the position of the elbow is missing');
    assert(wrist !== undefined, 'the position of the wrist is missing');
    assert(index !== undefined, 'the position of the index finger is missing');
    assert(middle !== undefined, 'the position of the middle finger is missing');
    assert(little !== undefined, 'the position of the little finger is missing');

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
