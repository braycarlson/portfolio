import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { add_bubbles, type Bubbling } from './bubbles';
import { create_highpass, filter_samples } from './filters';
import { add_bend, add_mode, type Bend, type Mode } from './modes';
import { add_burst, type Burst } from './noise';
import { create_samples, fade_edges } from './samples';
import type { Random } from '@/philosophy/engine/random';
import type { Pair } from '@/philosophy/engine/vector';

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
    assert(recipe.seconds > 0, 'the duration is not positive');
    assert(typeof random === 'function', 'the random source is not a function');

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
    assert(modes.length > 0, 'the list of modes is empty');
    assert(typeof random === 'function', 'the random source is not a function');

    return modes.map((mode) => ({
        ...mode,
        gain: mode.gain * (1 + GAIN_LOOSE * (2 * random() - 1)),
        hertz: mode.hertz * (1 + PITCH_LOOSE * (2 * random() - 1)),
        phase: 2 * Math.PI * random(),
    }));
}

export function scatter(plan: Scatter, random: Random): readonly Mode[] {
    assert(plan.fade > 0, 'the fade time is not positive');
    assert(plan.total > 0, 'the number of modes is not positive');
    assert(typeof random === 'function', 'the random source is not a function');

    const { fade, gain, hertz, rings, start = 0, total } = plan;
    assert(Math.min(...hertz, ...rings) > 0, 'a frequency or a ring time is not positive');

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
