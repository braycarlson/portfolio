import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { STRIDE } from './beetles';

const PICTURES = 4;

export interface Toy {
    readonly flip?: boolean;
    readonly place: Vector;
    readonly way: number;
}

export function wind_up({ flip = false, place, way }: Toy): Part {
    assert(typeof flip === 'boolean', 'the toy looks nowhere');
    assert(place[1] >= 0, 'the toy is below the ground');
    assert(way >= 0, 'the toy runs backwards');

    const [x, , z] = place;
    const picture = Math.floor(way / STRIDE * PICTURES) % PICTURES;

    return {
        contacts: [{ place: [x, z], share: 0.5, wide: 18 }],
        sprites: [{
            flip: !flip,
            frame: find_thing('props', `toy-${picture}`),
            place,
            sheet: 'props',
        }],
    };
}
