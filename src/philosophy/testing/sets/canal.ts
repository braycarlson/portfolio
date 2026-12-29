import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { string_up } from '../cast/garlands';
import type { Sprite, Water } from '../engine/moment';
import { BAY, plant_quay, ROPE } from './harbor';
import { build, sort_deep, type Thing } from './plants';

const CLEAR = 420;
const HALF = 166;
const ROOM = 60;

const HOUSES: readonly Thing[] = Object.freeze([
    ['house-tall', [-318, 0, -196]],
    ['house-wide', [-560, 0, -180]],
    ['house-tall', [-800, 0, -200]],
    ['house-wide', [356, 0, -186]],
    ['house-tall', [610, 0, -206]],
    ['house-wide', [860, 0, -180]],
    ['lighthouse', [108, 0, -905]],
]);

export const LOW = 68;

export const CANAL = Object.freeze<Water>({ ...BAY, canal: [0, HALF], low: LOW });
export const QUAYS: readonly Sprite[] = Object.freeze(build_quays());

function build_quays(): Sprite[] {
    const plants = plant_quay(97, CLEAR);
    const dry = plants.filter(({ place: [x] }) => Math.abs(x) > HALF + ROOM);
    assert(at(dry, 0).sheet === 'town', 'the sheet of the first plant is not town');

    return sort_deep([...dry, ...build('town', HOUSES), ...string_up(ROPE)]);
}
