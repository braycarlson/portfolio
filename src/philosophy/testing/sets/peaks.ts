import { assert } from '@/assert';
import { string_up, type Garland } from '../cast/garlands';
import type { Motes, Sprite } from '../engine/moment';
import { build, plant_garden, sort_deep, type Row, type Thing } from './plants';

const CLEAR = 420;

const ROWS: readonly Row[] = Object.freeze([
    {
        cast: 1,
        gap: 128,
        names: ['sapling', 'stone', 'mound', 'sapling', 'stump', 'sapling'],
        sway: 0,
        z: [-460, -330],
    },
    {
        cast: 0,
        gap: 76,
        names: ['mound', 'grass', 'stone', 'flowers', 'mound', 'berries', 'grass'],
        sway: 0,
        z: [-300, -232],
    },
    {
        cast: 0,
        gap: 146,
        names: ['grass', 'mound', 'flowers', 'berries', 'mound'],
        sway: 0,
        z: [210, 330],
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

const THINGS: readonly Thing[] = Object.freeze([
    ['fir', [-560, 0, -270]],
    ['fir', [-332, 0, -640]],
    ['fir', [-730, 0, -430]],
    ['fir', [-905, 0, -260]],
    ['fir', [404, 0, -330]],
    ['fir', [560, 0, -640]],
    ['fir', [575, 0, -230]],
    ['fir', [760, 0, -420]],
    ['fir', [930, 0, -270]],
    ['tower', [-400, 0, -330]],
]);

export const HIGH_ROPE: Garland = Object.freeze({
    knots: [[-660, 316], [-190, 330], [262, 322], [700, 330]] as const,
    sag: 40,
    z: -150,
});

export const SNOW = Object.freeze<Motes>({
    count: 260,
    drift: [-12, -32, 0],
    high: [1000, 520, 260],
    low: [-1000, 0, -420],
    seed: 33,
    size: 3,
    speed: 0.7,
    tint: [0.80, 0.88, 1.0, 0.60],
    twinkle: 0,
});

export function plant_peaks(seed: number, clear = CLEAR): Sprite[] {
    assert(seed >= 0, 'the seed is negative');
    assert(clear >= 0, 'the width of the clearing is negative');

    const plants = plant_garden({ area: 'mountains', clear, rows: ROWS, seed });

    return sort_deep([...plants, ...build('mountains', THINGS, 1), ...string_up(HIGH_ROPE)]);
}
