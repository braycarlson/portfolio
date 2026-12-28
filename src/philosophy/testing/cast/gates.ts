import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { DISTANCE } from '../engine/view';
import type { Light } from './lanterns';
import { stand_post } from './posts';

const BEAT = 0.07;
const PEG_Z = 34;
const POST_Z = -50;
const RINGS: readonly number[] = Object.freeze([1, 2, 1, 2, 3, 2, 1, 2, 3, 0, 3, 2, 3, 0, 3, 0]);
const SEEN = (DISTANCE - PEG_Z) / (DISTANCE - POST_Z);
const SHAFT = -8;
const STRING_WIDE = 32;

export interface Gate {
    readonly light: Light;
    readonly rung?: number;
    readonly string: 'off' | 'on';
    readonly x: number;
}

export function find_string(x: number): Pair {
    assert(Number.isFinite(x), 'the gate stands nowhere');
    assert(PEG_Z > 0, 'the string does not cross the path');

    return [mix(find_peg(x), x + SHAFT, PEG_Z / (PEG_Z - POST_Z)), 0];
}

export function stand_gate({ light, rung = -1, string, x }: Gate, time: number): Part {
    assert(light.share >= 0, 'light is never negative');
    assert(Number.isFinite(rung), 'the bells never ring');
    assert(string.length > 0, 'the string is neither up nor down');
    assert(Number.isFinite(x), 'the gate stands nowhere');
    assert(time >= 0, 'time ran backwards');

    const beat = rung < 0 ? RINGS.length - 1 : Math.floor(rung / BEAT);
    const picture = at(RINGS, Math.min(beat, RINGS.length - 1));
    const peg = find_peg(x);
    const post = stand_post([x, 0, POST_Z], light, time);

    return {
        ...post,
        contacts: [...post.contacts ?? [], { place: [peg, PEG_Z], share: 0.5, wide: 5 }],
        sprites: [
            ...post.sprites ?? [],
            {
                frame: find_thing('common', string === 'on' ? `wire-${picture}` : 'wire-off'),
                place: [peg, 0, PEG_Z],
                sheet: 'common',
            },
        ],
    };
}

function find_peg(x: number): number {
    assert(Number.isFinite(x), 'the gate stands nowhere');
    assert(SEEN < 1, 'the peg is nearer than the post');

    return (x + SHAFT) * SEEN - STRING_WIDE;
}
