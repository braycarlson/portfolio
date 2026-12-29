import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { add_bubble, add_bubbles } from '../bubbles';
import { create_samples, find_peak, SAMPLE_RATE } from '../samples';
import { find_pitch, measure_powers } from './spectrum';

const AIR_HEAT_RATIO = 1.4;
const AIR_PRESSURE = 101_325;
const PADDED = 2 ** 18;
const WATER_DENSITY = 998;

function find_natural(radius: number): number {
    assert(radius > 0, 'the radius of the bubble is not positive');

    const stiff = Math.sqrt(3 * AIR_HEAT_RATIO * AIR_PRESSURE / WATER_DENSITY);
    const hertz = stiff / (2 * Math.PI * radius);
    assert(hertz > 0, 'the frequency is not positive');

    return hertz;
}

describe('a bubble', () => {
    test.each([0.0015, 0.003, 0.008])('of %d m sounds near the Minnaert frequency', (radius) => {
        const samples = create_samples(0.5);
        add_bubble(samples, { gain: 1, radius, rise: 0, start: 0 });
        const natural = find_natural(radius);
        const pitch = find_pitch(measure_powers(samples, PADDED), 0.5 * natural, 2 * natural);

        expect(pitch / natural).toBeGreaterThan(0.88);
        expect(pitch / natural).toBeLessThan(1.05);
    });

    test('increases in pitch while it rises', () => {
        const samples = create_samples(0.5);
        add_bubble(samples, { gain: 1, radius: 0.006, rise: 0.3, start: 0 });

        const [early, late] = [0, 0.04].map((seconds) => {
            const first = Math.round(seconds * SAMPLE_RATE);

            return find_pitch(measure_powers(samples.slice(first, first + 960), PADDED), 200, 2000);
        });

        expect(late).toBeGreaterThan(1.1 * Number(early));
    });

    test('wraps around the end of a loop', () => {
        const [plain, wrapped] = [create_samples(0.5), create_samples(0.5)];
        const bubble = { gain: 1, radius: 0.004, rise: 0.1 };
        const late = 23_500;
        add_bubble(plain, { ...bubble, start: 0 });
        add_bubble(wrapped, { ...bubble, start: late / SAMPLE_RATE }, true);

        const strays = plain.map((sample, index) => {
            return Math.abs(sample - (wrapped[(index + late) % plain.length] ?? 0));
        });

        expect(find_peak(strays)).toBeLessThan(1e-6);
    });

    test('add_bubbles creates the same bubbles for the same seed', () => {
        const [first, second] = [create_samples(1), create_samples(1)];
        const plan = {
            gain: 1,
            per_second: 40,
            radii: [0.002, 0.01],
            rises: [0.05, 0.2],
            seconds: 0.8,
        } as const;

        add_bubbles(first, create_random(5), plan);
        add_bubbles(second, create_random(5), plan);

        expect(find_peak(first)).toBeGreaterThan(0.01);
        expect([...second]).toEqual([...first]);
    });
});
