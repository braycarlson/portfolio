import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { create_bandpass, create_highpass, create_lowpass } from './filters';
import { cook, loosen, scatter } from './recipe';
import { NOTES, TONIC_HERTZ } from './tuning';
import type { Random } from '@/philosophy/engine/random';

export function render_crack(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0012,
        bends: [{ attack: 0.002, fade: 0.03, from: 230, gain: 0.35, glide: 0.02, to: 150 }],
        bursts: [{ attack: 0.001, fade: 0.005, filters: [create_bandpass(1500, 0.7)], gain: 0.2 }],
        modes: [
            ...loosen([
                { gain: 0.4, hertz: 610, ring: 0.08 },
                { gain: 0.3, hertz: 1180, ring: 0.06 },
            ], random),
            ...scatter({
                fade: 0.07,
                gain: 0.5,
                hertz: [380, 2300],
                rings: [0.015, 0.05],
                total: 22,
            }, random),
        ],
        seconds: 0.5,
    }, random);
}

export function render_jam(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bends: [
            { attack: 0.004, fade: 0.17, from: 74, gain: 0.7, glide: 0.06, to: 54 },
            { attack: 0.003, fade: 0.09, from: 128, gain: 0.4, glide: 0.05, to: 101 },
        ],
        bursts: [
            { attack: 0.004, fade: 0.08, filters: [create_lowpass(150)], gain: 0.8 },
            {
                attack: 0.002,
                fade: 0.035,
                filters: [create_lowpass(1500), create_highpass(220)],
                gain: 0.75,
            },
            {
                attack: 0.03,
                fade: 0.35,
                filters: [create_lowpass(700), create_highpass(110)],
                flutter: 0.8,
                gain: 0.26,
            },
        ],
        modes: [
            ...loosen([
                { gain: 0.5, hertz: 82, ring: 0.6 },
                { gain: 0.36, hertz: 131, ring: 0.42 },
                { gain: 0.32, hertz: 207, ring: 0.34 },
                { gain: 0.3, hertz: 344, ring: 0.26 },
                { gain: 0.22, hertz: 498, ring: 0.18 },
                { gain: 0.14, hertz: 772, ring: 0.12 },
            ], random),
            ...scatter({
                fade: 0.16,
                gain: 0.3,
                hertz: [260, 2200],
                rings: [0.02, 0.09],
                total: 60,
            }, random),
        ],
        seconds: 1.8,
    }, random);
}

export function render_lap(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bubbles: [{
            fade: 0.09,
            gain: 0.7,
            per_second: 24,
            radii: [0.004, 0.013],
            rises: [0.04, 0.2],
            seconds: 0.3,
            start: 0.03,
        }],
        bursts: [{
            attack: 0.04,
            fade: 0.07,
            filters: [create_lowpass(640), create_highpass(160)],
            flutter: 0.6,
            gain: 0.4,
        }],
        seconds: 0.7,
    }, random);
}

export function render_note(random: Random, note: number): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');
    assert(note >= 0, 'the note index is negative');
    assert(note < NOTES.length, 'the note index is out of range');

    const hertz = TONIC_HERTZ * at(NOTES, note);
    const longer = (TONIC_HERTZ / hertz) ** 0.35;
    const over = clamp((TONIC_HERTZ / hertz) ** 1.7, 0.75, 1.7);

    return cook({
        attack: 0.003,
        bends: [{ attack: 0.003, fade: 0.05, from: 136, gain: 0.5, glide: 0.03, to: 103 }],
        bursts: [{
            attack: 0.003,
            fade: 0.012,
            filters: [create_bandpass(2.4 * hertz, 0.7)],
            gain: 0.16,
        }],
        modes: [
            { gain: 1, hertz, ring: 1.9 * longer },
            { gain: 0.38, hertz: 1.0031 * hertz, phase: 1, ring: 1.5 * longer },
            { gain: 0.46 * over, hertz: 2.001 * hertz, ring: 1.1 * longer },
            { gain: 0.17 * over, hertz: 2.0104 * hertz, phase: 2, ring: 0.8 * longer },
            { gain: 0.26 * over, hertz: 2.998 * hertz, ring: 0.62 * longer },
            { gain: 0.2 * over, hertz: 4.04 * hertz, ring: 0.32 * longer },
            { gain: 0.1, hertz: 5.43 * hertz, ring: 0.17 * longer },
            { gain: 0.06, hertz: 6.8 * hertz, ring: 0.1 * longer },
            { gain: 0.045, hertz: 9.2 * hertz, ring: 0.06 },
        ],
        seconds: 2.2,
    }, random);
}

export function render_snap(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0008,
        bends: [{ attack: 0.003, fade: 0.1, from: 112, gain: 0.55, glide: 0.05, to: 81 }],
        bursts: [
            { attack: 0.003, fade: 0.06, filters: [create_lowpass(170)], gain: 0.6 },
            { attack: 0.0008, fade: 0.014, filters: [create_bandpass(1100, 0.6)], gain: 0.5 },
            {
                attack: 0.03,
                fade: 0.16,
                filters: [create_lowpass(900), create_highpass(150)],
                flutter: 0.9,
                gain: 0.12,
            },
        ],
        modes: [
            ...loosen([
                { gain: 0.4, hertz: 148, ring: 0.2 },
                { gain: 0.35, hertz: 392, ring: 0.12 },
                { gain: 0.25, hertz: 768, ring: 0.08 },
            ], random),
            ...scatter({
                fade: 0.09,
                gain: 0.45,
                hertz: [350, 2600],
                rings: [0.012, 0.06],
                total: 36,
            }, random),
        ],
        seconds: 1.1,
    }, random);
}

export function render_tap(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0012,
        bends: [{ attack: 0.002, fade: 0.02, from: 240, gain: 0.45, glide: 0.012, to: 175 }],
        modes: loosen([
            { gain: 0.6, hertz: 640, ring: 0.06 },
            { gain: 0.4, hertz: 1120, ring: 0.04 },
            { gain: 0.14, hertz: 1900, ring: 0.024 },
        ], random),
        seconds: 0.2,
    }, random);
}

export function render_thud(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bends: [{ attack: 0.003, fade: 0.07, from: 98, gain: 0.5, glide: 0.04, to: 72 }],
        bursts: [
            { attack: 0.003, fade: 0.045, filters: [create_lowpass(180)], gain: 0.55 },
            { attack: 0.001, fade: 0.014, filters: [create_bandpass(720, 0.6)], gain: 0.4 },
            {
                attack: 0.012,
                fade: 0.06,
                filters: [create_lowpass(640), create_highpass(180)],
                gain: 0.16,
            },
        ],
        modes: loosen([
            { gain: 0.42, hertz: 74, ring: 0.22 },
            { gain: 0.5, hertz: 116, ring: 0.21 },
            { gain: 0.5, hertz: 172, ring: 0.19 },
            { gain: 0.5, hertz: 268, ring: 0.16 },
            { gain: 0.42, hertz: 410, ring: 0.12 },
            { gain: 0.32, hertz: 545, ring: 0.09 },
            { gain: 0.22, hertz: 910, ring: 0.055 },
            { gain: 0.09, hertz: 1650, ring: 0.03 },
        ], random),
        seconds: 0.8,
    }, random);
}

export function render_tock(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0008,
        bends: [{ attack: 0.002, fade: 0.03, from: 185, gain: 0.5, glide: 0.02, to: 118 }],
        bursts: [
            { attack: 0.0008, fade: 0.005, filters: [create_bandpass(1500, 0.7)], gain: 0.16 },
            {
                attack: 0.01,
                fade: 0.035,
                filters: [create_lowpass(700), create_highpass(140)],
                gain: 0.08,
            },
        ],
        modes: loosen([
            { gain: 0.5, hertz: 930, ring: 0.06 },
            { gain: 0.4, hertz: 1480, ring: 0.045 },
            { gain: 0.2, hertz: 2350, ring: 0.032 },
            { gain: 0.08, hertz: 3600, ring: 0.02 },
        ], random),
        seconds: 0.3,
    }, random);
}

export function render_touch(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        attack: 0.0008,
        bends: [{ attack: 0.002, fade: 0.05, from: 190, gain: 0.6, glide: 0.02, to: 120 }],
        bursts: [{
            attack: 0.0006,
            fade: 0.004,
            filters: [create_bandpass(1700, 0.8)],
            gain: 0.16,
        }],
        modes: loosen([
            { gain: 0.5, hertz: 466, ring: 0.32 },
            { gain: 0.4, hertz: 842, ring: 0.1 },
            { gain: 0.3, hertz: 1390, ring: 0.06 },
            { gain: 0.16, hertz: 2140, ring: 0.045 },
        ], random),
        seconds: 0.6,
    }, random);
}
