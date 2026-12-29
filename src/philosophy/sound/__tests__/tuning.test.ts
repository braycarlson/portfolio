import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '@/philosophy/power-of-ten/content';
import { CHORDS, find_chord, find_note, find_tune, NOTES, TONIC_HERTZ } from '../tuning';

const LEAP_MAX = 5 / 3;
const PATH_MAX = 20;
const TUNES = 5;

const TUNE_NUMBERS = Object.freeze(Array.from({ length: TUNES }, (_, tune) => tune));

function read_tune(tune: number, total: number): readonly number[] {
    assert(tune >= 0, 'the tune index is negative');
    assert(total > 0, 'the number of stones is not positive');

    return Array.from({ length: total }, (_, stone) => at(NOTES, find_note(stone, total, tune)));
}

describe('a tune', () => {
    test.each(TUNE_NUMBERS)('number %d has no repeated notes or leaps beyond a sixth', (tune) => {
        const pitches = read_tune(tune, PATH_MAX);

        for (const [index, pitch] of pitches.slice(1).entries()) {
            const leap = pitch / at(pitches, index);

            expect(leap).not.toBe(1);
            expect(Math.max(leap, 1 / leap)).toBeLessThanOrEqual(LEAP_MAX + 1e-9);
        }
    });

    test.each(TUNE_NUMBERS)('number %d does not end on the tonic', (tune) => {
        for (let total = 1; total <= PATH_MAX; total += 1) {
            const pitches = read_tune(tune, total);
            const last = at(pitches, pitches.length - 1);

            expect(Number.isInteger(Math.log2(last))).toBe(false);
            expect(pitches).toEqual(read_tune(tune, PATH_MAX).slice(-total));
        }
    });

    test('find_note returns the tonic for a stone after the end of the path', () => {
        expect(at(NOTES, find_note(12, 9, 0))).toBe(1);
    });

    test('find_tune returns different tunes for consecutive pages', () => {
        const tunes = PAGES.map((_, page) => find_tune(page, PAGES.length));

        expect(at(tunes, tunes.length - 1)).toBe(at(tunes, 0));
        expect(new Set(tunes).size).toBe(TUNES);
        expect(tunes.slice(1).every((tune, index) => tune !== at(tunes, index))).toBe(true);
    });
});

describe('a chord', () => {
    test('changes at each step and is home at the last step of a page', () => {
        for (const { steps } of PAGES) {
            const chords = steps.map((_, step) => find_chord(step, steps.length));
            const changes = chords.slice(1).every((chord, index) => chord !== at(chords, index));

            expect(at(chords, chords.length - 1)).toBe('home');
            expect(changes).toBe(true);
        }
    });

    test('has ascending pitches between 50 and 400 Hz', () => {
        for (const pitches of Object.values(CHORDS)) {
            const sorted = [...pitches].sort((low, high) => low - high);

            expect(sorted).toEqual([...pitches]);
            expect(TONIC_HERTZ * at(pitches, 0)).toBeGreaterThan(50);
            expect(TONIC_HERTZ * at(pitches, pitches.length - 1)).toBeLessThan(400);
        }
    });
});
