import { add, cross, normalize, scale, subtract, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Side } from '../engine/figure';

const SIDEWAYS = 10;
const TURN = Math.PI / 180;

export const HELD_AT = 1.4;
export const REACH = 2.5;

export interface Pinch {
    readonly back: number;
    readonly depth: number;
    readonly fulcrum: number;
    readonly rise: number;
    readonly tilt: number;
}

export interface Reached {
    readonly elbow: Vector;
    readonly side: Side;
    readonly size: number;
    readonly wrist: Vector;
}

export interface Stick {
    readonly fulcrum: Vector;
    readonly palm: Vector;
    readonly pointed: Vector;
    readonly way: Vector;
}

export interface Turned {
    readonly bent: number;
    readonly roll: number;
    readonly tipped: number;
}

export function hold_stick(reached: Reached, turned: Turned, pinch: Pinch): Stick {
    assert(reached.size > 0, 'a hand has a size');
    assert(Number.isFinite(turned.bent), 'a wrist is bent by an angle');
    assert(Number.isFinite(turned.roll), 'a palm is turned inward by an angle');
    assert(Number.isFinite(turned.tipped), 'a stick is tipped up by an angle');
    assert(pinch.tilt < 0, 'a stick points toward the thumb');

    const { elbow, side, size, wrist } = reached;
    const hand = side === 'Left' ? -1 : 1;
    const along = normalize(subtract(wrist, elbow));
    const down = normalize([along[0] * along[1], along[1] ** 2 - 1, along[2] * along[1]]);
    const flat = lean(down, scale(cross(along, down), hand), turned.roll);
    const straight = lean(along, scale(cross(along, flat), -hand), SIDEWAYS);
    const way = lean(straight, scale(flat, -1), turned.bent);
    const palm = lean(flat, straight, turned.bent);
    const ahead = lean(way, scale(cross(way, palm), hand), 90 + pinch.tilt);
    const resting = lean(ahead, palm, pinch.rise);
    const held = add(scale(way, pinch.back * size), scale(palm, pinch.depth * size));

    return {
        fulcrum: add(wrist, add(held, scale(resting, pinch.fulcrum))),
        palm,
        pointed: lean(ahead, palm, pinch.rise - turned.tipped),
        way,
    };
}

function lean(from: Vector, to: Vector, degrees: number): Vector {
    assert(from.length === 3, 'a direction points somewhere');
    assert(to.length === 3, 'a direction points somewhere');
    assert(Number.isFinite(degrees), 'a direction turns by an angle');

    const angle = degrees * TURN;

    return add(scale(from, Math.cos(angle)), scale(to, Math.sin(angle)));
}
