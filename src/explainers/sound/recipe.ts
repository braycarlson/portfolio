import { mix } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { add_bubbles, type Bubbling } from './bubbles';
import { create_highpass, filter_samples } from './filters';
import { add_bend, add_mode, type Bend, type Mode } from './modes';
import { add_burst, type Burst } from './noise';
import { create_samples, fade_edges } from './samples';
import type { Random } from '@/explainers/engine/random';
import type { Pair } from '@/explainers/engine/vector';

const ATTACK_SECONDS = 0.002;
const FADE_SHARE = 0.15;
const GAIN_LOOSE = 0.3;
const PITCH_LOOSE = 0.012;
const RUMBLE_HERTZ = 40;

export interface Recipe {
    readonly attack?: number;
    readonly bends?: readonly Bend[];
    readonly bubbles?: readonly Bubbling[];
    readonly bursts?: readonly Burst[];
    readonly modes?: readonly Mode[];
    readonly seconds: number;
}

export interface Scatter {
    readonly fade: number;
    readonly gain: number;
    readonly hertz: Pair;
    readonly rings: Pair;
    readonly start?: number;
    readonly total: number;
}

export function cook(recipe: Recipe, random: Random): Float32Array {
    assert(recipe.seconds > 0, 'a sound takes time');
    assert(typeof random === 'function', 'no two sounds are the same');

    const { bends = [], bubbles = [], bursts = [], modes = [], seconds } = recipe;
    const samples = create_samples(seconds);

    for (const bend of bends) add_bend(samples, bend);
    for (const bubbling of bubbles) add_bubbles(samples, random, bubbling);
    for (const burst of bursts) add_burst(samples, random, burst);
    for (const mode of modes) add_mode(samples, mode, recipe.attack ?? ATTACK_SECONDS);

    const clean = filter_samples(samples, create_highpass(RUMBLE_HERTZ));
    fade_edges(clean, 0, FADE_SHARE * seconds);

    return clean;
}

export function loosen(modes: readonly Mode[], random: Random): readonly Mode[] {
    assert(modes.length > 0, 'there is nothing to loosen');
    assert(typeof random === 'function', 'no two sounds are the same');

    return modes.map((mode) => ({
        ...mode,
        gain: mode.gain * (1 + GAIN_LOOSE * (2 * random() - 1)),
        hertz: mode.hertz * (1 + PITCH_LOOSE * (2 * random() - 1)),
        phase: 2 * Math.PI * random(),
    }));
}

export function scatter(plan: Scatter, random: Random): readonly Mode[] {
    assert(plan.fade > 0, 'a break is loudest at first');
    assert(plan.total > 0, 'there is nothing to scatter');
    assert(typeof random === 'function', 'no two breaks are the same');

    const { fade, gain, hertz, rings, start = 0, total } = plan;
    assert(Math.min(...hertz, ...rings) > 0, 'every splinter has a pitch and rings');

    const [low, high] = hertz.map(Math.log) as [number, number];

    return Array.from({ length: total }, () => {
        const share = random();
        const late = -fade * Math.log(1 - 0.98 * random());

        return {
            gain: gain * random() ** 2 * Math.exp(-0.5 * late / fade),
            hertz: Math.exp(mix(low, high, share)),
            phase: 2 * Math.PI * random(),
            ring: mix(rings[1], rings[0], share) * (0.5 + random()),
            start: start + late,
        };
    });
}
