import { assert } from '@/assert';
import { at, scale, type Vector } from '@/philosophy/engine/vector';
import { RED, WARM } from '../cast/lanterns';
import type { Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_spots, find_thing } from '../engine/sheets';
import { plant_caves } from './caves';
import { sort_deep } from './plants';

const CLEAR = 420;
const FOOT: Vector = Object.freeze([172, 0, -96] as const);
const LAMP_REACH = 520;

export const CRAG: readonly Sprite[] = Object.freeze(build_crag());
export const SLOT: Vector = Object.freeze([FOOT[0] - 16, 38, FOOT[2] + 2] as const);

export const WINDOWS: readonly Vector[] = Object.freeze(
    find_spots('caves', 'wall').map(([x, y]): Vector => [FOOT[0] + x, y, FOOT[2] + 1]).reverse(),
);

export function light_windows(shares: readonly number[], broken = -1): Part {
    assert(shares.length === WINDOWS.length, 'the numbers of light levels and windows differ');
    assert(broken < WINDOWS.length, 'the index of the broken window is out of range');

    const lit = shares.reduce((sum, share) => sum + share, 0) / shares.length;
    const red = broken < 0 ? 0 : at(shares, broken);
    const middle: Vector = [FOOT[0], 150, FOOT[2] + 90];

    return {
        halos: broken < 0 ? [] : [{
            place: at(WINDOWS, broken),
            power: 0.34 * red,
            size: 60,
            tint: RED,
        }],
        lamps: [{
            place: middle,
            reach: LAMP_REACH,
            tint: scale(broken < 0 ? WARM : RED, 0.12 + lit * 0.6 + red * 0.2),
        }],
        sprites: shares.flatMap((share, index) => (
            share > 0 ? [light_window(index, share, index === broken)] : []
        )),
    };
}

function build_crag(): Sprite[] {
    const wall: Sprite = {
        cast: 1,
        frame: find_thing('caves', 'wall'),
        glow: 0.5,
        place: FOOT,
        sheet: 'caves',
    };

    const plants = plant_caves(31, CLEAR);
    assert(plants.length > 0, 'the list of plants is empty');

    return sort_deep([...plants, wall]);
}

function light_window(index: number, share: number, broken: boolean): Sprite {
    assert(index < WINDOWS.length, 'the window index is out of range');
    assert(share > 0, 'the light level of the window is not positive');
    assert(typeof broken === 'boolean', 'the broken flag is not a boolean');

    const name = `wall-${broken ? 'red' : 'pane'}-${WINDOWS.length - 1 - index}`;

    return {
        cast: 0,
        frame: find_thing('caves', name),
        glow: share,
        place: at(WINDOWS, index),
        sheet: 'caves',
    };
}
