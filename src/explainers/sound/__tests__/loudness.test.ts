import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { level_to, measure_loudness } from '../loudness';
import { SAMPLE_RATE } from '../samples';

const FULL_LUFS = -3.01;
const HERTZ_NEUTRAL = 997;

function create_wave(hertz: number, height: number): Float32Array {
    assert(hertz > 0, 'a pitch is above zero');
    assert(height > 0, 'a wave has a height');

    return Float32Array.from({ length: SAMPLE_RATE }, (_, index) => {
        return height * Math.sin(2 * Math.PI * hertz * index / SAMPLE_RATE);
    });
}

describe('loudness', () => {
    test('is what the broadcast standard says it is for its test tone', () => {
        expect(measure_loudness(create_wave(HERTZ_NEUTRAL, 1))).toBeCloseTo(FULL_LUFS, 1);
        expect(measure_loudness(create_wave(HERTZ_NEUTRAL, 0.1))).toBeCloseTo(FULL_LUFS - 20, 1);
    });

    test('is less for a deep tone and more for a high one', () => {
        const neutral = measure_loudness(create_wave(HERTZ_NEUTRAL, 0.5));

        expect(measure_loudness(create_wave(40, 0.5))).toBeLessThan(neutral - 3);
        expect(measure_loudness(create_wave(3000, 0.5))).toBeGreaterThan(neutral + 2);
    });

    test('is set to the level that is asked for, whatever it was', () => {
        for (const height of [0.001, 0.2, 5]) {
            const levelled = level_to(create_wave(440, height), -24);

            expect(measure_loudness(levelled)).toBeCloseTo(-24, 3);
        }
    });
});
