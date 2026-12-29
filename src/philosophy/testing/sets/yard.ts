import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { string_up } from '../cast/garlands';
import type { Sprite } from '../engine/moment';
import { plant_quay, ROPE } from './harbor';
import { build, sort_deep, type Thing } from './plants';

const CLEAR = 420;

const THINGS: readonly Thing[] = Object.freeze([
    ['garden-wall', [0, 0, -96]],
    ['house-tall', [-404, 0, -190]],
    ['house-wide', [-640, 0, -176]],
    ['house-tall', [-900, 0, -200]],
    ['house-wide', [430, 0, -184]],
    ['house-tall', [672, 0, -200]],
    ['house-wide', [920, 0, -180]],
    ['tree', [-292, 0, -110]],
    ['barrel', [288, 0, -112]],
]);

export const DOOR: Vector = Object.freeze([0, 14, -94] as const);
export const TOP = 120;
export const TOP_Z = -94;
export const HOOK: Vector = Object.freeze([20, 103, -94] as const);
export const YARD: readonly Sprite[] = Object.freeze(build_yard());

function build_yard(): Sprite[] {
    const plants = plant_quay(131, CLEAR);
    assert(at(plants, 0).sheet === 'town', 'the sheet of the first plant is not town');

    return sort_deep([...plants, ...build('town', THINGS), ...string_up(ROPE)]);
}
