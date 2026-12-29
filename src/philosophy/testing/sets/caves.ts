import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { Motes, Sprite, Water } from '../engine/moment';
import type { Part } from '../engine/parts';
import { plant_garden, type Row } from './plants';

const GLIMMERS: readonly { readonly place: Vector; readonly tint: Vector }[] = Object.freeze([
    { place: [-330, 60, -150], tint: [0.10, 0.62, 0.66] },
    { place: [330, 70, -160], tint: [0.50, 0.24, 0.86] },
]);

const GLIMMER_REACH = 520;

const ROWS: readonly Row[] = Object.freeze([
    {
        cast: 0,
        gap: 293,
        glow: 0.5,
        names: ['column', 'mushroom', 'column', 'column', 'mushroom', 'mushroom', 'column'],
        size: 1.2,
        sway: 0,
        z: [-960, -860],
    },
    {
        cast: 0,
        gap: 73,
        glow: 0.6,
        names: ['stone', 'mushrooms', 'fern', 'crystals-teal', 'stone', 'fern', 'crystals-violet'],
        size: 1.5,
        sway: 0,
        z: [-1000, -860],
    },
    {
        cast: 0,
        gap: 683,
        glow: 0.7,
        names: ['mushroom', 'column', 'mushroom'],
        sway: 0,
        z: [-600, -520],
    },
    {
        cast: 0,
        gap: 228,
        glow: 0.6,
        names: ['stone', 'crystals-violet', 'mushrooms'],
        sway: 0,
        z: [-600, -500],
    },
    {
        cast: 0,
        gap: 64,
        glow: 0.5,
        names: [
            'grass',
            'stone',
            'crystals-violet',
            'grass',
            'fern',
            'mushrooms',
            'grass',
            'crystals-teal',
            'stars',
            'cone',
        ],
        sway: 0.02,
        z: [-226, -200],
    },
    {
        cast: 0,
        gap: 64,
        glow: 0.5,
        names: ['grass', 'stars', 'fern', 'stone', 'grass', 'crystals-rose'],
        sway: 0.04,
        z: [214, 262],
    },
    {
        cast: 0,
        gap: 93,
        glow: 0.5,
        names: ['fern', 'mushrooms', 'grass', 'fern', 'crystals-violet'],
        sway: 0.03,
        z: [270, 340],
    },
    {
        cast: 0,
        frames: true,
        gap: 512,
        glow: 0.5,
        names: ['thicket-a', 'thicket-b'],
        sway: 0,
        z: [400, 440],
    },
    {
        cast: 0,
        frames: true,
        gap: 342,
        glow: 0.5,
        high: 432,
        names: ['canopy-a', 'canopy-b'],
        sway: 0,
        z: [300, 360],
    },
]);

export const LAKE = Object.freeze<Water>({
    back: -206,
    clear: 0.62,
    deep: [0.010, 0.052, 0.090],
    shine: 0.8,
    waves: 7,
});

export const SPORES = Object.freeze<Motes>({
    count: 70,
    high: [1000, 260, -60],
    low: [-1000, 20, -620],
    seed: 9,
    size: 5,
    speed: 0.8,
    tint: [0.42, 0.90, 1.0, 1.3],
    twinkle: 1,
});

export function glimmer(time: number): Part {
    assert(time >= 0, 'the time is negative');

    return {
        lamps: GLIMMERS.map(({ place, tint }, index) => {
            const beat = 0.92 + 0.08 * Math.sin(time * 0.9 + index * 2);
            const [red, green, blue] = tint;

            return { place, reach: GLIMMER_REACH, tint: [red * beat, green * beat, blue * beat] };
        }),
        motes: [SPORES],
    };
}

export function plant_caves(seed: number, clear = 0): readonly Sprite[] {
    assert(seed >= 0, 'the seed is negative');
    assert(clear >= 0, 'the width of the clearing is negative');

    return Object.freeze(plant_garden({ area: 'caves', clear, rows: ROWS, seed }));
}
