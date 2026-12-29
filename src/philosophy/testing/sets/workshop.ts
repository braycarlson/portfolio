import { assert } from '@/assert';
import type { Pair, Vector } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { sort_deep } from './plants';
import { open_view, plant_woods } from './woods';

const CLEAR = 4000;
const TOP = 65;
const VIEW: Pair = Object.freeze([-170, 250] as const);

export const BENCH: Vector = Object.freeze([96, 0, -84] as const);
export const STRAW: Vector = Object.freeze([-14, 0, -104] as const);
export const TABLE: Vector = Object.freeze([BENCH[0], TOP, BENCH[2] + 1] as const);
export const WORKSHOP: readonly Sprite[] = Object.freeze(build_workshop());

function build_workshop(): Sprite[] {
    const things = [['bench', BENCH], ['straw', STRAW]] as const;

    const built = things.map(([name, place]): Sprite => ({
        cast: 1,
        frame: find_thing('props', name),
        place,
        sheet: 'props',
    }));

    const plants = open_view(plant_woods(91, CLEAR), VIEW);
    assert(plants.length > 0, 'the list of plants is empty');
    assert(TABLE[1] > 0, 'the height of the table is not positive');

    return sort_deep([...plants, ...built]);
}
