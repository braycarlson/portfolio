import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { find_thing, type SheetName } from '../engine/sheets';
import { plant_woods } from './woods';

const CLEAR = 430;
const YARD = 330;

export const BOARD: Vector = Object.freeze([176, 0, -84] as const);
export const LANE: readonly Sprite[] = Object.freeze(build_lane());

function build_lane(): Sprite[] {
    const things: readonly (readonly [SheetName, string, Vector])[] = [
        ['props', 'board', BOARD],
        ['forest', 'house-round', [-316, 0, -236]],
        ['forest', 'house-stump', [420, 0, -252]],
    ];

    const built = things.map(([sheet, name, place]): Sprite => ({
        cast: 1,
        frame: find_thing(sheet, name),
        glow: sheet === 'forest' ? 1 : 0,
        place,
        sheet,
    }));

    const plants = plant_woods(57, CLEAR).filter(({ place }) => (
        Math.abs(place[2]) > YARD || Math.abs(place[2]) < 268
    ));

    assert(plants.length > 0, 'nothing grows along the lane');

    return [...plants, ...built].sort((left, right) => left.place[2] - right.place[2]);
}
