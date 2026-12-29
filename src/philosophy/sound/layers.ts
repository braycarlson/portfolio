import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { create_noise_loop, create_tone_loop, pour, swell_loop } from './loops';
import type { Random } from '@/philosophy/engine/random';

export const TONE_HERTZ = 116.54;

function air_at(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return smooth(90, 420, hertz) / (1 + (hertz / 620) ** 2.4);
}

function grind_at(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return smooth(24, 55, hertz) / (1 + (hertz / 85) ** 2) + 0.02 / (1 + (hertz / 700) ** 4);
}

function still_at(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return smooth(60, 240, hertz) / (1 + (hertz / 430) ** 2.2);
}

function stream_at(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return smooth(110, 420, hertz) / (1 + (hertz / 900) ** 2.6);
}

function tone_at(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    const partial = hertz / TONE_HERTZ;
    const vowel = 0.5 * Math.exp(-(((hertz - 560) / 240) ** 2));
    const level = partial ** -1.35 / (1 + (hertz / 1100) ** 3) * (1 + vowel);
    assert(level > 0, 'the level is not positive');

    return level;
}

export function render_air(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return create_noise_loop(random, air_at);
}

export function render_grind(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return swell_loop(create_noise_loop(random, grind_at), random, [
        { depth: 0.25, turns: 5 },
        { depth: 0.2, turns: 13 },
        { depth: 0.18, turns: 31 },
    ]);
}

export function render_still(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return swell_loop(create_noise_loop(random, still_at), random, [
        { depth: 0.35, turns: 1 },
        { depth: 0.3, turns: 3 },
        { depth: 0.2, turns: 7 },
    ]);
}

export function render_stream(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const loop = create_noise_loop(random, stream_at);
    pour(loop, random, 70, 0.9);

    return swell_loop(loop, random, [{ depth: 0.2, turns: 4 }, { depth: 0.15, turns: 11 }]);
}

export function render_tone(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return create_tone_loop(random, { cents: 9, hertz: TONE_HERTZ, shape: tone_at });
}
