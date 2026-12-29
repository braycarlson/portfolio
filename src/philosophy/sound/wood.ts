import { assert } from '@/assert';
import { create_bandpass, create_highpass, create_lowpass } from './filters';
import { cook, loosen } from './recipe';
import type { Random } from '@/philosophy/engine/random';

export function render_deck(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    return cook({
        bends: [{ attack: 0.003, fade: 0.08, from: 118, gain: 0.45, glide: 0.04, to: 92 }],
        bursts: [
            { attack: 0.003, fade: 0.04, filters: [create_lowpass(190)], gain: 0.4 },
            { attack: 0.0008, fade: 0.009, filters: [create_bandpass(900, 0.6)], gain: 0.24 },
            {
                attack: 0.03,
                fade: 0.1,
                filters: [create_lowpass(700), create_highpass(180)],
                flutter: 0.5,
                gain: 0.12,
            },
        ],
        modes: loosen([
            { gain: 0.5, hertz: 118, ring: 0.28 },
            { gain: 0.7, hertz: 203, ring: 0.27 },
            { gain: 0.72, hertz: 311, ring: 0.22 },
            { gain: 0.58, hertz: 468, ring: 0.16 },
            { gain: 0.38, hertz: 702, ring: 0.1 },
            { gain: 0.2, hertz: 1060, ring: 0.06 },
            { gain: 0.09, hertz: 1580, ring: 0.035 },
        ], random),
        seconds: 0.9,
    }, random);
}
