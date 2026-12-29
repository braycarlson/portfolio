import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import {
    create_bandpass,
    create_highpass,
    create_lowpass,
    filter_samples,
    type Filter,
} from '../filters';
import { SAMPLE_RATE } from '../samples';

const CENTER = 1000;

function measure_gain(filter: Filter, hertz: number): number {
    assert(filter.b.length === 3, 'the filter does not have 3 b coefficients');
    assert(hertz > 0, 'the frequency is not positive');

    const wave = Float32Array.from({ length: SAMPLE_RATE }, (_, index) => {
        return Math.sin(2 * Math.PI * hertz * index / SAMPLE_RATE);
    });

    const settled = filter_samples(wave, filter).slice(SAMPLE_RATE / 2);
    const power = settled.reduce((sum, sample) => sum + sample ** 2, 0) / settled.length;
    assert(power > 0, 'the power of the filtered wave is not positive');

    return 10 * Math.log10(2 * power);
}

describe('the filter functions', () => {
    test('create_lowpass attenuates by 12 dB per octave above the cutoff', () => {
        const filter = create_lowpass(CENTER);

        expect(measure_gain(filter, 50)).toBeCloseTo(0, 2);
        expect(measure_gain(filter, CENTER)).toBeCloseTo(-3.01, 1);
        expect(measure_gain(filter, 4 * CENTER)).toBeLessThan(-23);
    });

    test('create_highpass attenuates by 12 dB per octave below the cutoff', () => {
        const filter = create_highpass(CENTER);

        expect(measure_gain(filter, 12 * CENTER)).toBeCloseTo(0, 2);
        expect(measure_gain(filter, CENTER)).toBeCloseTo(-3.01, 1);
        expect(measure_gain(filter, CENTER / 4)).toBeLessThan(-23);
    });

    test('create_bandpass has its highest gain at the center', () => {
        const filter = create_bandpass(CENTER, 2);

        expect(measure_gain(filter, CENTER)).toBeCloseTo(0, 2);
        expect(measure_gain(filter, CENTER / 2)).toBeLessThan(-8);
        expect(measure_gain(filter, 2 * CENTER)).toBeLessThan(-8);
    });

    test('filter_samples does not change its input', () => {
        const samples = Float32Array.from([1, -1, 0.5, 0.25]);
        filter_samples(samples, create_lowpass(CENTER));

        expect([...samples]).toEqual([1, -1, 0.5, 0.25]);
    });
});
