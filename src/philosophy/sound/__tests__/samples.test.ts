import { describe, expect, test } from 'bun:test';
import {
    count_samples,
    create_samples,
    fade_edges,
    find_peak,
    mix_into,
    to_gain,
} from '../samples';

describe('the sample functions', () => {
    test('the number of samples is the duration multiplied by the sample rate', () => {
        expect(count_samples(1)).toBe(48_000);
        expect(create_samples(0.25).length).toBe(12_000);
    });

    test('fade_edges fades both ends and does not change the middle', () => {
        const samples = new Float32Array(4800).fill(1);
        fade_edges(samples, 0.01, 0.02);

        expect(samples[0]).toBe(0);
        expect(samples[4799]).toBe(0);
        expect(samples[240]).toBeCloseTo(0.5, 6);
        expect(samples[4799 - 480]).toBeCloseTo(0.5, 6);
        expect(samples.slice(480, 4800 - 960).every((sample) => sample === 1)).toBe(true);
    });

    test('find_peak returns the largest absolute value', () => {
        expect(find_peak(Float32Array.from([0.25, -0.75, 0.5]))).toBe(0.75);
    });

    test('mix_into adds samples at an offset and drops those past the end', () => {
        const target = new Float32Array(100).fill(1);
        mix_into(target, Float32Array.from([1, 2, 3]), 0.5, 98 / 48_000);

        expect([...target.slice(96)]).toEqual([1, 1, 1.5, 2]);
        expect(target.length).toBe(100);
    });

    test('to_gain converts decibels to a linear gain', () => {
        expect(to_gain(0)).toBe(1);
        expect(to_gain(20 * Math.log10(2))).toBeCloseTo(2, 12);
        expect(to_gain(-20)).toBeCloseTo(0.1, 12);
    });
});
