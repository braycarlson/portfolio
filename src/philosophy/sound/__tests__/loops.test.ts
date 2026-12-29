import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { create_noise_loop, create_tone_loop, LOOP_SECONDS, pour, swell_loop } from '../loops';
import { find_peak } from '../samples';
import { find_pitch, measure_powers, share_of } from './spectrum';

function find_steps(loop: Float32Array): { readonly seam: number; readonly usual: number } {
    assert(loop.length > 1, 'the loop has fewer than 2 samples');

    const steps = loop.map((sample, index) => {
        return Math.abs(sample - (loop[(index + 1) % loop.length] ?? 0));
    });

    return { seam: steps[steps.length - 1] ?? 0, usual: find_peak(steps.slice(0, -1)) };
}

function shape_low(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return hertz < 500 ? 1 : 0;
}

function shape_saw(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    return 100 / hertz;
}

describe('a loop', () => {
    test('has no discontinuity at its seam', () => {
        const random = create_random(11);
        const swells = [{ depth: 0.3, turns: 3 }];
        const loop = swell_loop(create_noise_loop(random, shape_low), random, swells);
        pour(loop, random, 60, 0.5);
        const { seam, usual } = find_steps(loop);

        expect(seam).toBeLessThanOrEqual(usual);
        expect(usual).toBeLessThan(0.2);
    });

    test('of noise has the spectrum of its shape function', () => {
        const loop = create_noise_loop(create_random(12), shape_low);
        const powers = measure_powers(loop);

        expect(share_of(powers, 0, 500)).toBeGreaterThan(0.999);
        expect(share_of(powers, 0, 250)).toBeCloseTo(0.5, 1);
        expect(find_peak(loop)).toBeCloseTo(1, 6);
    });

    test('of a tone is in tune and has no power between the harmonics', () => {
        const hertz = 116.54;
        const loop = create_tone_loop(create_random(13), { cents: 9, hertz, shape: shape_saw });
        const powers = measure_powers(loop);
        const first = find_pitch(powers, 80, 160);
        const between = share_of(powers, 1.2 * hertz, 1.8 * hertz);

        expect(Math.abs(1200 * Math.log2(first / hertz))).toBeLessThan(12);
        expect(between).toBeLessThan(1e-6);
    });

    test('swell_loop applies the depth and the turns of a swell', () => {
        const loop = new Float32Array(2 ** 18).fill(1);
        const swollen = swell_loop(loop, create_random(14), [{ depth: 0.4, turns: 2 }]);
        const lows = swollen.filter((sample) => sample < 0.65).length;

        const starts = swollen.filter((sample, index) => {
            return sample < 1 ? (swollen[index - 1] ?? 0) >= 1 : false;
        });

        expect(LOOP_SECONDS).toBeCloseTo(5.46, 2);
        expect(find_peak(swollen)).toBeCloseTo(1.4, 3);
        expect(lows).toBeGreaterThan(0);
        expect(starts.length).toBe(2);
    });
});
