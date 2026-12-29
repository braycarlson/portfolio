import { assert } from '@/assert';
import { is_vector, scale, type Vector } from '@/philosophy/engine/vector';
import { play, type Role } from '../engine/actors';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import type { Post } from './paths';

const BODY = Object.freeze({ deep: 20, wide: 52 });
const HALO = 120;
const LEGS = Object.freeze({ deep: 20, wide: 38 });
const REACH = 620;
const TINT: Vector = Object.freeze([1.55, 1.04, 0.55] as const);

export interface Places {
    readonly angela: Vector;
    readonly ellie: Vector;
    readonly mamas: Vector;
}

export function act(role: Role): Part {
    assert(role.sheet !== 'angela', 'the sheet of the role is angela, not ellie or mamas');

    const { contacts, shades, sprite } = play(role);

    return { contacts, sprites: [...shades, sprite] };
}

export function carry(role: Omit<Role, 'glow' | 'sheet'>, time: number): Part {
    assert(role.clock >= 0, 'the film time is negative');
    assert(time >= 0, 'the time is negative');

    const flame = 0.94 + 0.04 * Math.sin(time * 9.1) + 0.02 * Math.sin(time * 23.7);
    const played = play({ ...role, glow: flame, sheet: 'angela' });
    const { contacts, face, lamp, shades, sprite } = played;
    assert(lamp !== null, 'the position of the lamp is null');

    const [x, y, z] = lamp;

    return {
        carried: true,
        contacts,
        halos: [{ place: [x, y, z + 4], power: 0.16 * flame, size: HALO, tint: TINT }],
        lamps: [{ place: [x, y, z + 8], reach: REACH, tint: scale(TINT, flame) }],
        sprites: [...shades, sprite, ...face],
    };
}

export function choose_place({ aspect }: Now, wide: Vector, narrow: Vector): Vector {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(is_vector(wide, narrow), 'the wide or narrow position is not a valid vector');

    return aspect > 1 ? wide : narrow;
}

export function give_room({ angela, ellie, mamas }: Places): Post[] {
    assert(is_vector(angela, ellie, mamas), 'the position of an actor is not a valid vector');
    assert(LEGS.wide < BODY.wide, 'the legs of Angela are not narrower than the body of a cat');

    return [
        { ...LEGS, place: [angela[0], angela[2]] },
        { ...BODY, place: [ellie[0], ellie[2]] },
        { ...BODY, place: [mamas[0], mamas[2]] },
    ];
}
