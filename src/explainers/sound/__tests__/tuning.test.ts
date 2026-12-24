import { describe, expect, test } from 'bun:test';
import { PAGES } from '@/explainers/power-of-ten/content';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { CHORDS, find_chord, find_note, find_tune, NOTES, TONIC_HERTZ } from '../tuning';

const LEAP_MAX = 5 / 3;
const PATH_MAX = 20;
const TUNES = 5;

const TUNE_NUMBERS = Object.freeze(Array.from({ length: TUNES }, (_, tune) => tune));

function read_tune(tune: number, total: number): readonly number[] {
    assert(tune >= 0, 'the tunes are counted from zero');
    assert(total > 0, 'a path has at least one stone');

    return Array.from({ length: total }, (_, stone) => at(NOTES, find_note(stone, total, tune)));
}

describe('a tune', () => {
    test.each(TUNE_NUMBERS)('number %d never repeats a note or leaps past a sixth', (tune) => {
        const pitches = read_tune(tune, PATH_MAX);

        for (const [index, pitch] of pitches.slice(1).entries()) {
            const leap = pitch / at(pitches, index);

            expect(leap).not.toBe(1);
            expect(Math.max(leap, 1 / leap)).toBeLessThanOrEqual(LEAP_MAX + 1e-9);
        }
    });

    test.each(TUNE_NUMBERS)('number %d leaves the note that ends it to the bowl', (tune) => {
        for (let total = 1; total <= PATH_MAX; total += 1) {
            const pitches = read_tune(tune, total);
            const last = at(pitches, pitches.length - 1);

            expect(Number.isInteger(Math.log2(last))).toBe(false);
            expect(pitches).toEqual(read_tune(tune, PATH_MAX).slice(-total));
        }
    });

    test('has a note for a stone beyond the end of the path', () => {
        expect(at(NOTES, find_note(12, 9, 0))).toBe(1);
    });

    test('is not the one of the page before, and the last page plays the first one', () => {
        const tunes = PAGES.map((_, page) => find_tune(page, PAGES.length));

        expect(at(tunes, tunes.length - 1)).toBe(at(tunes, 0));
        expect(new Set(tunes).size).toBe(TUNES);
        expect(tunes.slice(1).every((tune, index) => tune !== at(tunes, index))).toBe(true);
    });
});

describe('a chord', () => {
    test('is not the one of the step before, and every page ends at home', () => {
        for (const { steps } of PAGES) {
            const chords = steps.map((_, step) => find_chord(step, steps.length));
            const changes = chords.slice(1).every((chord, index) => chord !== at(chords, index));

            expect(at(chords, chords.length - 1)).toBe('home');
            expect(changes).toBe(true);
        }
    });

    test('goes from low to high, not too deep to hear and not above the tune', () => {
        for (const pitches of Object.values(CHORDS)) {
            const sorted = [...pitches].sort((low, high) => low - high);

            expect(sorted).toEqual([...pitches]);
            expect(TONIC_HERTZ * at(pitches, 0)).toBeGreaterThan(50);
            expect(TONIC_HERTZ * at(pitches, pitches.length - 1)).toBeLessThan(400);
        }
    });
});
