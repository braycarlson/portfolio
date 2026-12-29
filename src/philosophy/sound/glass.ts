import { assert } from '@/assert';
import { create_bandpass, create_highpass, create_lowpass } from './filters';
import { cook, loosen, scatter } from './recipe';
import { TONIC_HERTZ } from './tuning';
import type { Random } from '@/philosophy/engine/random';

export function render_bowl(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const hertz = 2 * TONIC_HERTZ;
    const low = TONIC_HERTZ / 2;

    return cook({
        attack: 0.005,
        bends: [{ attack: 0.005, fade: 0.12, from: 1.25 * low, gain: 0.45, glide: 0.04, to: low }],
        bursts: [{ attack: 0.001, fade: 0.007, filters: [create_bandpass(1900, 0.7)], gain: 0.05 }],
        modes: [
            { gain: 0.55, hertz: 0.5 * hertz, ring: 3.6 },
            { gain: 0.24, hertz: 0.75 * hertz, phase: 1, ring: 3.2 },
            { gain: 1, hertz, ring: 5.4 },
            { gain: 0.6, hertz: hertz + 0.6, phase: 2, ring: 5 },
            { gain: 0.16, hertz: 1.25 * hertz, phase: 0.5, ring: 3.4 },
            { gain: 0.2, hertz: 1.5 * hertz, phase: 1.5, ring: 3 },
            { gain: 0.22, hertz: 2.996 * hertz, ring: 2.4 },
            { gain: 0.13, hertz: 2.996 * hertz + 1.3, phase: 2.5, ring: 2.1 },
            { gain: 0.07, hertz: 5.04 * hertz, ring: 1.2 },
            { gain: 0.022, hertz: 8.9 * hertz, ring: 0.45 },
        ],
        seconds: 6,
    }, random);
}

export function render_chime(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0015,
        bursts: [{
            attack: 0.0006,
            fade: 0.003,
            filters: [create_bandpass(2400, 0.8)],
            gain: 0.05,
        }],
        modes: loosen([
            { gain: 0.4, hertz: 0.5 * TONIC_HERTZ, ring: 0.3 },
            { gain: 0.5, hertz: 2 * TONIC_HERTZ, ring: 0.9 },
            { gain: 0.4, hertz: 5.99 * TONIC_HERTZ, ring: 0.5 },
            { gain: 0.14, hertz: 10.1 * TONIC_HERTZ, ring: 0.25 },
        ], random),
        seconds: 1.2,
    }, random);
}

export function render_knock(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bends: [{ attack: 0.003, fade: 0.09, from: 124, gain: 0.6, glide: 0.04, to: 98 }],
        bursts: [{
            attack: 0.0008,
            fade: 0.006,
            filters: [create_bandpass(1300, 0.7)],
            gain: 0.12,
        }],
        modes: loosen([
            { gain: 0.6, hertz: 196, ring: 1.3 },
            { gain: 0.42, hertz: 411, ring: 1 },
            { gain: 0.3, hertz: 688, ring: 0.7 },
            { gain: 0.18, hertz: 1093, ring: 0.45 },
            { gain: 0.1, hertz: 1624, ring: 0.3 },
            { gain: 0.05, hertz: 2390, ring: 0.18 },
        ], random),
        seconds: 1.8,
    }, random);
}

export function render_shard(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const hertz = 1200 + 1100 * random();

    return cook({
        attack: 0.0006,
        modes: loosen([
            { gain: 0.6, hertz, ring: 0.16 },
            { gain: 0.4, hertz: 1.62 * hertz, ring: 0.1 },
            { gain: 0.2, hertz: 2.31 * hertz, ring: 0.06 },
        ], random),
        seconds: 0.4,
    }, random);
}

export function render_shatter(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0015,
        bends: [{ attack: 0.004, fade: 0.14, from: 104, gain: 0.55, glide: 0.06, to: 73 }],
        bursts: [
            { attack: 0.004, fade: 0.07, filters: [create_lowpass(170)], gain: 0.55 },
            {
                attack: 0.003,
                fade: 0.05,
                filters: [create_bandpass(1700, 0.5), create_lowpass(4200)],
                gain: 0.2,
            },
            {
                attack: 0.05,
                fade: 0.5,
                filters: [create_highpass(900), create_lowpass(3600)],
                flutter: 1,
                gain: 0.035,
            },
        ],
        modes: [
            ...loosen([
                { gain: 0.4, hertz: 233, ring: 0.5 },
                { gain: 0.3, hertz: 466, ring: 0.8 },
                { gain: 0.2, hertz: 1398, ring: 0.6 },
            ], random),
            ...scatter({
                fade: 0.06,
                gain: 0.2,
                hertz: [700, 4600],
                rings: [0.12, 0.9],
                total: 90,
            }, random),
            ...scatter({
                fade: 0.7,
                gain: 0.09,
                hertz: [1100, 4200],
                rings: [0.1, 0.6],
                start: 0.12,
                total: 70,
            }, random),
        ],
        seconds: 3.2,
    }, random);
}
