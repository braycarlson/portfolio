import { assert } from '@/utils/assert';
import { add_bubbles } from './bubbles';
import { transform } from './fourier';
import { find_peak, SAMPLE_RATE } from './samples';
import type { Random } from '@/explainers/engine/random';

const HARMONICS_MAX = 40;
const HERTZ_MAX = 9_000;
const LOOP_SAMPLES = 2 ** 18;
const SPREAD_REACH = 2.6;

export const LOOP_SECONDS = LOOP_SAMPLES / SAMPLE_RATE;

export type Shape = (hertz: number) => number;

export interface Tone {
    readonly cents: number;
    readonly hertz: number;
    readonly shape: Shape;
}

export interface Swell {
    readonly depth: number;
    readonly turns: number;
}

function create_loop(levels: Float64Array, random: Random): Float32Array {
    assert(levels.length === LOOP_SAMPLES / 2, 'a loop has a level for every pitch in it');
    assert(typeof random === 'function', 'a loop needs a source of chance');

    const imaginary = new Float64Array(LOOP_SAMPLES);
    const real = new Float64Array(LOOP_SAMPLES);

    for (let index = 1; index < levels.length; index += 1) {
        const level = levels[index] ?? 0;
        const turn = 2 * Math.PI * random();
        imaginary[index] = level * Math.sin(turn);
        real[index] = level * Math.cos(turn);
    }

    transform({ imaginary, real });
    const loop = Float32Array.from(real);
    const peak = find_peak(loop);
    assert(peak > 0, 'the loop is silent');

    return loop.map((sample) => sample / peak);
}

export function create_noise_loop(random: Random, shape: Shape): Float32Array {
    assert(typeof random === 'function', 'a loop needs a source of chance');
    assert(typeof shape === 'function', 'noise has a level at every pitch');

    const levels = new Float64Array(LOOP_SAMPLES / 2);

    for (let index = 1; index < levels.length; index += 1) {
        const hertz = index / LOOP_SECONDS;
        levels[index] = hertz < HERTZ_MAX ? shape(hertz) : 0;
    }

    return create_loop(levels, random);
}

export function create_tone_loop(random: Random, { cents, hertz, shape }: Tone): Float32Array {
    assert(typeof random === 'function', 'a loop needs a source of chance');
    assert(typeof shape === 'function', 'a tone has a level at every pitch');
    assert(cents > 0, 'a warm tone is a little wide');
    assert(hertz > 0, 'a tone has a pitch');

    const levels = new Float64Array(LOOP_SAMPLES / 2);

    for (let harmonic = 1; harmonic <= HARMONICS_MAX; harmonic += 1) {
        const center = harmonic * hertz;
        const wide = center * (2 ** (cents / 1200) - 1);
        const first = Math.max(1, Math.floor((center - SPREAD_REACH * wide) * LOOP_SECONDS));
        const last = Math.ceil((center + SPREAD_REACH * wide) * LOOP_SECONDS);

        if (center > HERTZ_MAX) break;

        for (let index = first; index <= last; index += 1) {
            const off = (index / LOOP_SECONDS - center) / wide;
            const level = shape(center) * Math.exp(-(off ** 2)) / Math.sqrt(wide);
            levels[index] = (levels[index] ?? 0) + level;
        }
    }

    return create_loop(levels, random);
}

export function pour(loop: Float32Array, random: Random, per_second: number, gain: number): void {
    assert(loop.length === LOOP_SAMPLES, 'only a whole loop can go round');
    assert(typeof random === 'function', 'bubbles need a source of chance');
    assert(per_second > 0, 'water that pours has bubbles in it');
    assert(gain > 0, 'the bubbles can be heard');

    add_bubbles(loop, random, {
        gain,
        per_second,
        radii: [0.0022, 0.0125],
        rises: [0.02, 0.22],
        seconds: LOOP_SECONDS,
        wraps: true,
    });
}

export function swell_loop(
    loop: Float32Array,
    random: Random,
    swells: readonly Swell[],
): Float32Array {
    assert(loop.length === LOOP_SAMPLES, 'only a whole loop can go round');
    assert(typeof random === 'function', 'a swell starts at any point');
    assert(swells.every(({ turns }) => Number.isInteger(turns)), 'a swell ends where it began');

    const phases = swells.map(() => 2 * Math.PI * random());

    return loop.map((sample, index) => {
        const round = 2 * Math.PI * index / LOOP_SAMPLES;

        const level = swells.reduce((product, { depth, turns }, place) => {
            return product * (1 + depth * Math.sin(turns * round + (phases[place] ?? 0)));
        }, 1);

        return sample * level;
    });
}
