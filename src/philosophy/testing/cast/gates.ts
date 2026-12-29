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
    assert(Number.isFinite(x), 'the x coordinate of the gate is not finite');
    assert(PEG_Z > 0, 'the z coordinate of the peg is not positive');

    return [mix(find_peg(x), x + SHAFT, PEG_Z / (PEG_Z - POST_Z)), 0];
}

export function stand_gate({ light, rung = -1, string, x }: Gate, time: number): Part {
    assert(light.share >= 0, 'the light level of the lantern is negative');
    assert(Number.isFinite(rung), 'the time since the bells rang is not finite');
    assert(string.length > 0, 'the state of the string is empty');
    assert(Number.isFinite(x), 'the x coordinate of the gate is not finite');
    assert(time >= 0, 'the time is negative');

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
    assert(Number.isFinite(x), 'the x coordinate of the gate is not finite');
    assert(SEEN < 1, 'the peg is not closer to the camera than the post');

    return (x + SHAFT) * SEEN - STRING_WIDE;
}
