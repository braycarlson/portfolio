import { assert } from '@/assert';
import {
    add,
    at,
    dot,
    is_vector,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { rotate } from '../engine/basis';
import type { Cast } from '../engine/cast';
import type { Rig, Side } from '../engine/figure';

export function find_rig({ layout }: Cast, prefix: string): Rig {
    assert(layout.bones.length > 0, 'the cast has no bones');
    assert(typeof prefix === 'string', 'a player is told apart by a name');

    const rig = layout.rigs?.find((other) => other.prefix === prefix);
    assert(rig !== undefined, `the cast has no player called ${prefix}`);

    return rig;
}

export function find_within(cast: Cast, place: Vector, bone = ''): Vector {
    assert(cast.layout.bones.length > 0, 'the cast has no bones');
    assert(is_vector(place), 'a place is somewhere');
    assert(typeof bone === 'string', 'a bone has a name');

    const zero = locate(cast, bone, VECTOR_ZERO);
    const off = subtract(place, zero);

    return [
        dot(subtract(locate(cast, bone, [1, 0, 0]), zero), off),
        dot(subtract(locate(cast, bone, [0, 1, 0]), zero), off),
        dot(subtract(locate(cast, bone, [0, 0, 1]), zero), off),
    ];
}

function locate(cast: Cast, bone: string, place: Vector): Vector {
    assert(cast.layout.bones.length > 0, 'the cast has no bones');
    assert(typeof bone === 'string', 'a bone has a name');
    assert(is_vector(place), 'a place is somewhere');

    return bone === '' ? cast.locate(place) : read_fixed(cast, bone, place);
}

export function read_fixed(cast: Cast, bone: string, place: Vector): Vector {
    assert(cast.layout.bones.length > 0, 'the cast has no bones');
    assert(bone.length > 0, 'a bone has a name');
    assert(place.every(Number.isFinite), 'a place is somewhere');

    const { shift, turned } = cast.read(bone);

    return cast.locate(add(rotate(turned, place), shift));
}

export function read_joint(cast: Cast, prefix: string, name: string): Vector {
    assert(cast.layout.bones.length > 0, 'the cast has no bones');
    assert(typeof prefix === 'string', 'a player is told apart by a name');
    assert(name.length > 0, 'a joint has a name');

    const { names, rest } = find_rig(cast, prefix);

    return read_fixed(cast, prefix + name, at(rest, names.indexOf(name)));
}

export function read_tip(cast: Cast, prefix: string, side: Side, finger: number): Vector {
    assert(cast.layout.bones.length > 0, 'the cast has no bones');
    assert(typeof prefix === 'string', 'a player is told apart by a name');
    assert(side.length > 0, 'a hand is left or right');
    assert(finger < 5, 'a hand has five fingers');

    const { tips } = find_rig(cast, prefix);
    const tip = at(tips, finger + (side === 'Left' ? 0 : 5));

    return read_fixed(cast, `${prefix}${side}Finger${finger + 1}3`, tip);
}
