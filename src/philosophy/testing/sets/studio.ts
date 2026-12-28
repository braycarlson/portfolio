import { assert } from '@/assert';
import type { Pair, Vector } from '@/philosophy/engine/vector';
import { string_up, type Garland } from '../cast/garlands';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { sort_deep } from './plants';
import { open_view, plant_woods } from './woods';

const BENCH: Vector = Object.freeze([20, 0, -84] as const);
const CLEAR = 4000;
const TOP = 65;
const VIEW: Pair = Object.freeze([-190, 300] as const);

export const CAMERA: Vector = Object.freeze([64, 0, -136] as const);
export const SHELF: Vector = Object.freeze([BENCH[0], TOP, BENCH[2] + 1] as const);

export const LINE: Garland = Object.freeze({
    knots: [[-544, 304], [544, 304]] as const,
    sag: 104,
    z: -140,
});

export const STUDIO: readonly Sprite[] = Object.freeze(build_studio());

function build_studio(): Sprite[] {
    const things = [['bench', BENCH], ['camera', CAMERA]] as const;

    const built = things.map(([name, place]): Sprite => ({
        cast: 1,
        frame: find_thing('props', name),
        place,
        sheet: 'props',
    }));

    const plants = open_view(plant_woods(111, CLEAR), VIEW);
    assert(plants.length > 0, 'nothing grows around the bench');
    assert(CAMERA[2] > LINE.z, 'the prints cannot come out behind the camera');

    return sort_deep([...plants, ...built, ...string_up(LINE)]);
}
