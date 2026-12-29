import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { level_to, measure_loudness } from '../loudness';
import { SAMPLE_RATE } from '../samples';

const FULL_LUFS = -3.01;
const HERTZ_NEUTRAL = 997;

function create_wave(hertz: number, height: number): Float32Array {
    assert(hertz > 0, 'the frequency is not positive');
    assert(height > 0, 'the amplitude is not positive');

    return Float32Array.from({ length: SAMPLE_RATE }, (_, index) => {
        return height * Math.sin(2 * Math.PI * hertz * index / SAMPLE_RATE);
    });
}

describe('the loudness of a wave', () => {
    test('is -3.01 LUFS for a 997 Hz sine at full scale', () => {
        expect(measure_loudness(create_wave(HERTZ_NEUTRAL, 1))).toBeCloseTo(FULL_LUFS, 1);
        expect(measure_loudness(create_wave(HERTZ_NEUTRAL, 0.1))).toBeCloseTo(FULL_LUFS - 20, 1);
    });

    test('is lower at 40 Hz and higher at 3 kHz than at 997 Hz', () => {
        const neutral = measure_loudness(create_wave(HERTZ_NEUTRAL, 0.5));

        expect(measure_loudness(create_wave(40, 0.5))).toBeLessThan(neutral - 3);
        expect(measure_loudness(create_wave(3000, 0.5))).toBeGreaterThan(neutral + 2);
    });

    test('level_to sets the given loudness for any amplitude', () => {
        for (const height of [0.001, 0.2, 5]) {
            const levelled = level_to(create_wave(440, height), -24);

            expect(measure_loudness(levelled)).toBeCloseTo(-24, 3);
        }
    });
});
