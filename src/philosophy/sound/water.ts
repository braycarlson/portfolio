import { assert } from '@/assert';
import { add_bubble } from './bubbles';
import { create_bandpass, create_highpass, create_lowpass } from './filters';
import { cook } from './recipe';
import { create_samples, fade_edges } from './samples';
import type { Random } from '@/philosophy/engine/random';

export function render_close(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const lower = 0.94 + 0.12 * random();

    return cook({
        bends: [
            { attack: 0.02, fade: 0.1, from: 102 * lower, gain: 1, glide: 0.11, to: 226 * lower },
            {
                attack: 0.012,
                fade: 0.065,
                from: 148 * lower,
                gain: 0.5,
                glide: 0.08,
                start: 0.1 + 0.03 * random(),
                to: 318 * lower,
            },
            {
                attack: 0.01,
                fade: 0.045,
                from: 206 * lower,
                gain: 0.28,
                glide: 0.06,
                start: 0.18 + 0.05 * random(),
                to: 420 * lower,
            },
        ],
        bubbles: [{
            fade: 0.38,
            gain: 0.3,
            per_second: 46,
            radii: [0.004, 0.015],
            rises: [0.04, 0.22],
            seconds: 1.3,
            start: 0.09,
        }],
        bursts: [{
            attack: 0.06,
            fade: 0.24,
            filters: [create_lowpass(560), create_highpass(90)],
            flutter: 0.7,
            gain: 0.16,
        }],
        seconds: 1.9,
    }, random);
}

export function render_drop(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const samples = create_samples(0.5);
    const radius = 0.0021 + 0.0022 * random();

    add_bubble(samples, { gain: 0.3, radius: 0.55 * radius, rise: 0.05, start: 0 });
    add_bubble(samples, { gain: 1, radius, rise: 0.16 + 0.2 * random(), start: 0.012 });

    if (random() < 0.5) {
        add_bubble(samples, { gain: 0.35, radius: 0.8 * radius, rise: 0.3, start: 0.05 });
    }

    fade_edges(samples, 0, 0.1);

    return samples;
}

export function render_plunge(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bends: [{ attack: 0.006, fade: 0.1, from: 82, gain: 0.6, glide: 0.08, to: 62 }],
        bubbles: [
            {
                fade: 0.3,
                gain: 0.5,
                per_second: 150,
                radii: [0.0011, 0.0042],
                rises: [0.02, 0.2],
                seconds: 1,
                start: 0.05,
            },
            {
                fade: 0.2,
                gain: 0.3,
                per_second: 40,
                radii: [0.005, 0.014],
                rises: [0.03, 0.15],
                seconds: 0.6,
                start: 0.02,
            },
        ],
        bursts: [
            { attack: 0.005, fade: 0.07, filters: [create_lowpass(160)], gain: 0.5 },
            { attack: 0.003, fade: 0.04, filters: [create_bandpass(480, 0.5)], gain: 0.42 },
            {
                attack: 0.03,
                fade: 0.17,
                filters: [create_lowpass(2100), create_highpass(240)],
                flutter: 0.6,
                gain: 0.24,
            },
            {
                attack: 0.05,
                fade: 0.24,
                filters: [create_lowpass(5200), create_highpass(2000)],
                flutter: 1,
                gain: 0.035,
            },
        ],
        seconds: 1.7,
    }, random);
}

export function render_rise(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bubbles: [{
            fade: 0.3,
            gain: 0.5,
            per_second: 95,
            radii: [0.002, 0.008],
            rises: [0.03, 0.22],
            seconds: 1,
            start: 0.08,
        }],
        bursts: [{
            attack: 0.09,
            fade: 0.15,
            filters: [create_lowpass(1300), create_highpass(180)],
            flutter: 0.6,
            gain: 0.4,
        }],
        seconds: 1.5,
    }, random);
}
