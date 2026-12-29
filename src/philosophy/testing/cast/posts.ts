import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { hang, type Light } from './lanterns';

const HOOK = Object.freeze([15, 53] as const);
const WIDE = 14;

export function stand_post(place: Vector, light: Light, time: number): Part {
    assert(place[1] === 0, 'the y coordinate of the post is not 0');
    assert(light.share >= 0, 'the light level of the lantern is negative');
    assert(time >= 0, 'the time is negative');

    const [x, , z] = place;

    const lantern = hang({
        ...light,
        kind: 'drop',
        place: [x + HOOK[0], HOOK[1], z + 1],
        time,
    });

    return {
        ...lantern,
        contacts: [{ place: [x, z], share: 0.6, wide: WIDE }],
        sprites: [
            { frame: find_thing('common', 'post'), place, sheet: 'common' },
            ...lantern.sprites ?? [],
        ],
    };
}
