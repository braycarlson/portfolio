import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { string_up, type Garland } from '../cast/garlands';
import type { Motes, Sprite, Water } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { PERIOD, wrap } from '../engine/wrap';
import { build, plant_garden, sort_deep, type Row, type Thing } from './plants';

const CLEAR = 420;
const EDGE = -300;

const BOATS: readonly Boat[] = Object.freeze([
    { back: true, name: 'boat-red', speed: 7, x: 330, z: -470 },
    { back: false, name: 'boat-blue', speed: 5, x: -40, z: -640 },
    { back: true, name: 'boat-yellow', speed: 4, x: 560, z: -800 },
    { back: false, name: 'boat-red', speed: 4, x: -760, z: -880 },
    { back: true, name: 'boat-yellow', speed: 6, x: -520, z: -560 },
]);

const HOUSES: readonly Thing[] = Object.freeze([
    ['house-wide', [-330, 0, -176]],
    ['house-tall', [-560, 0, -210]],
    ['house-wide', [-812, 0, -180]],
    ['house-tall', [980, 0, -200]],
    ['house-wide', [740, 0, -190]],
    ['house-tall', [500, 0, -216]],
    ['stall', [-126, 0, -196]],
    ['tree', [-470, 0, -150]],
    ['tree', [390, 0, -190]],
    ['barrel', [404, 0, -150]],
    ['crate', [-196, 0, -140]],
    ['lighthouse', [208, 0, -905]],
]);

const ROWS: readonly Row[] = Object.freeze([
    {
        cast: 1,
        gap: 205,
        names: ['mooring', 'lamp', 'mooring', 'flowers', 'mooring'],
        sway: 0,
        z: [-290, -282],
    },
    {
        cast: 1,
        gap: 158,
        names: ['rope', 'barrel', 'flowers', 'crate', 'apples', 'flowers'],
        sway: 0,
        z: [-272, -240],
    },
    {
        cast: 0,
        gap: 228,
        names: ['flowers', 'barrel', 'flowers', 'rope', 'crate'],
        sway: 0,
        z: [280, 340],
    },
    {
        cast: 0,
        frames: true,
        gap: 512,
        names: ['thicket-a', 'thicket-b'],
        sway: 0,
        z: [400, 440],
    },
    {
        cast: 0,
        frames: true,
        gap: 342,
        high: 432,
        names: ['canopy-a', 'canopy-b'],
        sway: 0,
        z: [300, 360],
    },
]);

const DUST = Object.freeze<Motes>({
    count: 36,
    high: [1000, 300, -60],
    low: [-1000, 30, -300],
    seed: 21,
    size: 4,
    speed: 0.8,
    tint: [1.0, 0.94, 0.72, 0.9],
    twinkle: 1,
});

export const BAY = Object.freeze<Water>({
    back: EDGE,
    clear: 0.7,
    deep: [0.055, 0.30, 0.52],
    shine: 1.6,
    waves: 0,
});

export const ROPE: Garland = Object.freeze({
    knots: [[-660, 316], [-190, 330], [262, 322], [700, 330]] as const,
    sag: 40,
    z: -150,
});

export const HARBOR: readonly Sprite[] = Object.freeze(build_harbor());

interface Boat {
    readonly back: boolean;
    readonly name: string;
    readonly speed: number;
    readonly x: number;
    readonly z: number;
}

export function breathe(time: number, low = 0, way = 0): Part {
    assert(time >= 0, 'the time is negative');
    assert(low >= 0, 'the drop from the quay to the water is negative');
    assert(way >= 0, 'the distance is negative');

    return { motes: [DUST], ...sail(time, low, way) };
}

export function sail(time: number, low = 0, way = 0): Part {
    assert(time >= 0, 'the time is negative');
    assert(low >= 0, 'the drop from the quay to the water is negative');
    assert(way >= 0, 'the distance is negative');

    return {
        sprites: BOATS.map(({ back, name, speed, x, z }, index): Sprite => {
            const far = x + (back ? -speed : speed) * time - way;
            const rock = Math.round(Math.sin(time * 1.1 + index * 1.9) * 1.2);

            return {
                cast: 0,
                flip: !back,
                frame: find_thing('town', name),
                place: [wrap(far + PERIOD / 2, PERIOD) - PERIOD / 2, rock - 7 - low, z],
                sheet: 'town',
            };
        }),
    };
}

export function plant_quay(seed: number, clear = CLEAR): Sprite[] {
    assert(seed >= 0, 'the seed is negative');
    assert(clear >= 0, 'the width of the clearing is negative');

    return plant_garden({ area: 'town', clear, rows: ROWS, seed });
}

function build_harbor(): Sprite[] {
    const plants = plant_quay(71);
    assert(at(plants, 0).sheet === 'town', 'the sheet of the first plant is not town');

    return sort_deep([...plants, ...build('town', HOUSES), ...string_up(ROPE)]);
}
