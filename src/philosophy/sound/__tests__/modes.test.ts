import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { add_bend, add_mode } from '../modes';
import { create_samples, find_peak, SAMPLE_RATE } from '../samples';
import { find_pitch, measure_powers } from './spectrum';

const PADDED = 2 ** 18;

function around(samples: Float32Array, seconds: number, wide: number): Float32Array {
    assert(samples.length > 0, 'the list of samples is empty');
    assert(seconds >= wide / 2, 'the part starts before the first sample');

    const first = Math.round((seconds - wide / 2) * SAMPLE_RATE);

    return samples.slice(first, first + Math.round(wide * SAMPLE_RATE));
}

describe('add_mode', () => {
    test('adds a wave with the frequency of the mode', () => {
        const samples = create_samples(1);
        add_mode(samples, { gain: 1, hertz: 311, ring: 1 }, 0.002);
        const pitch = find_pitch(measure_powers(samples, PADDED), 100, 1000);

        expect(Math.abs(1200 * Math.log2(pitch / 311))).toBeLessThan(1);
    });

    test('decays by 60 dB during the ring time', () => {
        const samples = create_samples(2);
        add_mode(samples, { gain: 1, hertz: 500, ring: 0.8 }, 0.002);
        const early = find_peak(around(samples, 0.1, 0.02));
        const late = find_peak(around(samples, 0.9, 0.02));

        expect(20 * Math.log10(early / late)).toBeCloseTo(60, 0);
    });

    test('is silent before the start time', () => {
        const samples = create_samples(1);
        add_mode(samples, { gain: 1, hertz: 500, ring: 0.3, start: 0.5 }, 0.002);

        expect(find_peak(samples.slice(0, SAMPLE_RATE / 2))).toBe(0);
        expect(find_peak(samples.slice(SAMPLE_RATE / 2))).toBeGreaterThan(0.8);
    });

    test('does not exceed the gain', () => {
        const samples = create_samples(1);
        add_mode(samples, { gain: 0.6, hertz: 220, phase: 1.2, ring: 0.9 }, 0.004);

        expect(find_peak(samples)).toBeLessThanOrEqual(0.6 + 1e-6);
    });
});

describe('add_bend', () => {
    test('changes the frequency from the start value to the end value', () => {
        const samples = create_samples(1);
        add_bend(samples, { attack: 0.002, fade: 2, from: 800, gain: 1, glide: 0.1, to: 400 });

        const [first, middle, last] = [0.02, 0.1, 0.9].map((seconds) => {
            return find_pitch(measure_powers(around(samples, seconds, 0.04), PADDED), 200, 1200);
        });

        expect(first).toBeGreaterThan(690);
        expect(middle).toBeGreaterThan(500);
        expect(middle).toBeLessThan(590);
        expect(last).toBeCloseTo(400, -1);
    });
});
