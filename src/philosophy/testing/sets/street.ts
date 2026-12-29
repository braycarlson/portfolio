import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { plant_quay } from './harbor';
import { build, sort_deep, type Thing } from './plants';

const CLEAR = 560;

const HOUSES: readonly Thing[] = Object.freeze([
    ['house-tall', [-404, 0, -188]],
    ['house-wide', [-176, 0, -172]],
    ['house-tall', [56, 0, -188]],
    ['house-wide', [284, 0, -172]],
    ['house-tall', [512, 0, -188]],
    ['house-wide', [740, 0, -176]],
    ['house-wide', [-640, 0, -176]],
]);

const THINGS: readonly Thing[] = Object.freeze([
    ['barrel', [-60, 0, -140]],
    ['crate', [164, 0, -138]],
    ['flowers', [-300, 0, -136]],
    ['flowers', [1010, 0, -150]],
    ['lamp', [-930, 0, -176]],
    ['stall', [936, 0, -190]],
    ['tree', [420, 0, -138]],
    ['tree', [-800, 0, -160]],
]);

export const COUNT = 5;

export const LAST: Vector = Object.freeze(find_gable(at(HOUSES, 0)));

export const CHIMNEYS: readonly Vector[] = Object.freeze(HOUSES.slice(0, COUNT).map(find_chimney));
export const GABLES: readonly Vector[] = Object.freeze(HOUSES.slice(0, COUNT).map(find_gable));
export const STREET: readonly Sprite[] = Object.freeze(build_street());

function build_street(): Sprite[] {
    const plants = plant_quay(83, CLEAR);
    assert(at(plants, 0).sheet === 'town', 'the sheet of the first plant is not town');

    return sort_deep([...plants, ...build('town', [...HOUSES, ...THINGS])]);
}

function find_chimney([name, [x, , z]]: Thing): Vector {
    assert(name.startsWith('house'), 'the name of the thing does not start with house');
    assert(Number.isFinite(x), 'the x coordinate of the house is not finite');
    assert(z < 0, 'the z coordinate of the house is not negative');

    return name === 'house-tall' ? [x + 41, 276, z - 1] : [x - 57, 264, z - 1];
}

function find_gable([name, [x, , z]]: Thing): Vector {
    assert(name.startsWith('house'), 'the name of the thing does not start with house');
    assert(Number.isFinite(x), 'the x coordinate of the house is not finite');
    assert(z < 0, 'the z coordinate of the house is not negative');

    return name === 'house-tall' ? [x - 13, 274, z + 1] : [x + 33, 256, z + 1];
}
