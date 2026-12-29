import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { create_lowpass } from '../filters';
import { add_burst, create_noise } from '../noise';
import { create_samples, SAMPLE_RATE } from '../samples';
import { measure_powers, share_of } from './spectrum';

function level_between(samples: Float32Array, from: number, to: number): number {
    assert(samples.length > 0, 'the list of samples is empty');
    assert(to > from, 'the end of the part is not after its start');

    const part = samples.slice(Math.round(from * SAMPLE_RATE), Math.round(to * SAMPLE_RATE));

    const level = Math.sqrt(part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length);
    assert(level > 0, 'the level is not positive');

    return level;
}

describe('noise', () => {
    test('has a flat spectrum and no DC offset', () => {
        const noise = create_noise(create_random(9), 2 ** 16);
        const mean = noise.reduce((sum, sample) => sum + sample, 0) / noise.length;
        const powers = measure_powers(noise);

        expect(Math.abs(mean)).toBeLessThan(0.01);
        expect(share_of(powers, 0, 12_000)).toBeCloseTo(0.5, 1);
        expect(share_of(powers, 6000, 12_000)).toBeCloseTo(0.25, 1);
    });

    test('in a burst decays to about a third during the fade time', () => {
        const samples = create_samples(2);
        const fade = 0.25;

        add_burst(samples, create_random(4), {
            attack: 0.01,
            fade,
            filters: [create_lowpass(8000)],
            gain: 1,
        });

        const early = level_between(samples, 0.05, 0.15);
        const late = level_between(samples, 0.05 + fade, 0.15 + fade);

        expect(early / late).toBeGreaterThan(2.4);
        expect(early / late).toBeLessThan(3.1);
        expect(level_between(samples, 0.01, 0.03)).toBeGreaterThan(0.75);
        expect(level_between(samples, 0.01, 0.03)).toBeLessThan(1.15);
    });

    test('in a burst contains only frequencies that pass the filters', () => {
        const samples = create_samples(1);

        add_burst(samples, create_random(4), {
            attack: 0.01,
            fade: 0.1,
            filters: [create_lowpass(400), create_lowpass(400)],
            gain: 1,
        });

        expect(share_of(measure_powers(samples), 0, 800)).toBeGreaterThan(0.97);
    });
});
