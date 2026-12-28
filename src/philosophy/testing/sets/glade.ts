import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Post } from '../cast/paths';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { plant_caves } from './caves';
import { sort_deep } from './plants';

const CLEAR = 4000;
const SKIRT_GAP = 41;
const STEM: Vector = Object.freeze([70, 0, -58] as const);

const SKIRT: readonly string[] = Object.freeze([
    'grass',
    'fern',
    'stars',
    'grass',
    'stone',
    'fern',
    'grass',
]);

export const CAP: Vector = Object.freeze([STEM[0], 235, STEM[2] + 40] as const);
export const FOOT: Post = Object.freeze({ deep: 56, place: [STEM[0], -100] as const, wide: 156 });
export const GLADE: readonly Sprite[] = Object.freeze(build_glade());

function build_glade(): Sprite[] {
    const mushroom: Sprite = {
        cast: 1,
        frame: find_thing('caves', 'mushroom'),
        glow: 1,
        place: STEM,
        sheet: 'caves',
    };

    const skirt = SKIRT.map((name, index): Sprite => ({
        cast: 0,
        flip: index % 2 === 1,
        frame: find_thing('caves', name),
        glow: 0.3,
        place: [
            STEM[0] + (index - (SKIRT.length - 1) / 2) * SKIRT_GAP,
            0,
            STEM[2] + 3 + index * 5 % 7,
        ],
        sheet: 'caves',
        size: 0.75,
        sway: 0.03,
    }));

    const plants = plant_caves(43, CLEAR);
    assert(plants.length > 0, 'nothing grows around the glade');

    return sort_deep([...plants, mushroom, ...skirt]);
}
