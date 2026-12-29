import { assert } from '@/assert';
import type { Pair } from '@/philosophy/engine/vector';
import type { Motes, Sprite } from '../engine/moment';
import { plant_garden, type Row } from './plants';

const FRONT = 264;

const ROWS: readonly Row[] = Object.freeze([
    { cast: 0, gap: 170, names: ['twins', 'oak', 'twins'], size: 1.4, sway: 0, z: [-900, -760] },
    { cast: 0, gap: 34, names: ['bush', 'fern', 'bush'], sway: 0.02, z: [-880, -700] },
    { cast: 1, gap: 340, names: ['oak', 'twins'], size: 1.2, sway: 0, z: [-600, -470] },
    { cast: 0, gap: 30, names: ['fern', 'bush', 'grass', 'fern'], sway: 0.03, z: [-640, -460] },
    { cast: 0, gap: 36, names: ['grass', 'tuft', 'fern', 'sprout'], sway: 0.05, z: [-450, -330] },
    { cast: 1, gap: 683, names: ['oak', 'twins', 'oak'], sway: 0, z: [-330, -290] },
    { cast: 1, gap: 200, names: ['mushrooms', 'stone', 'fern'], sway: 0.01, z: [-300, -256] },
    {
        cast: 0,
        gap: 30,
        names: ['tuft', 'clover', 'grass', 'tuft', 'clover', 'sprout', 'stars'],
        sway: 0.05,
        z: [-262, -214],
    },
    {
        cast: 0,
        gap: 44,
        names: ['tuft', 'clover', 'tuft', 'grass', 'clover', 'stars'],
        sway: 0.05,
        z: [214, 262],
    },
    { cast: 0, gap: 74, names: ['grass', 'bluebells', 'fern', 'tuft'], sway: 0.04, z: [270, 340] },
    {
        cast: 0,
        frames: true,
        gap: 512,
        names: ['thicket-a', 'thicket-b'],
        sway: 0.02,
        z: [400, 440],
    },
    {
        cast: 0,
        frames: true,
        gap: 683,
        high: 432,
        names: ['canopy-a', 'canopy-b'],
        sway: 0,
        z: [300, 360],
    },
    {
        cast: 0,
        gap: 256,
        high: 640,
        names: ['canopy-a', 'canopy-b'],
        size: 1.6,
        sway: 0,
        z: [-288, -282],
    },
]);

export const FIREFLIES = Object.freeze<Motes>({
    count: 50,
    high: [1000, 210, -60],
    low: [-1000, 24, -420],
    seed: 5,
    size: 6,
    speed: 1,
    tint: [1.0, 0.86, 0.34, 1.6],
    twinkle: 1,
});

export function open_view(plants: readonly Sprite[], [left, right]: Pair): readonly Sprite[] {
    assert(plants.length > 0, 'the list of plants is empty');
    assert(right > left, 'the x range of the view is empty');

    return plants.filter(({ place: [x, , z] }) => z < FRONT || x < left || x > right);
}

export function plant_woods(seed: number, clear = 0): readonly Sprite[] {
    assert(seed >= 0, 'the seed is negative');
    assert(clear >= 0, 'the width of the clearing is negative');

    return Object.freeze(plant_garden({ area: 'forest', clear, rows: ROWS, seed }));
}
