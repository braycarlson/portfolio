import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';

export const TONIC_HERTZ = 233.08;

const [LOW_FIVE, LOW_SIX, ONE, TWO, THREE, FIVE, SIX, HIGH_ONE] = [
    3 / 4,
    5 / 6,
    1,
    9 / 8,
    5 / 4,
    3 / 2,
    5 / 3,
    2,
];

export const NOTES = Object.freeze([
    LOW_FIVE,
    LOW_SIX,
    ONE,
    TWO,
    THREE,
    FIVE,
    SIX,
    HIGH_ONE,
]);

const TUNES = Object.freeze([
    Object.freeze([
        LOW_FIVE,
        ONE,
        TWO,
        THREE,
        FIVE,
        THREE,
        TWO,
        ONE,
        LOW_SIX,
        ONE,
        TWO,
        FIVE,
        THREE,
        FIVE,
        SIX,
        HIGH_ONE,
        SIX,
        FIVE,
        THREE,
        TWO,
    ]),
    Object.freeze([
        THREE,
        TWO,
        ONE,
        LOW_SIX,
        ONE,
        TWO,
        THREE,
        TWO,
        FIVE,
        THREE,
        SIX,
        FIVE,
        THREE,
        TWO,
        ONE,
        LOW_SIX,
        ONE,
        TWO,
        THREE,
        FIVE,
    ]),
    Object.freeze([
        FIVE,
        THREE,
        TWO,
        THREE,
        FIVE,
        SIX,
        THREE,
        TWO,
        ONE,
        THREE,
        SIX,
        THREE,
        FIVE,
        HIGH_ONE,
        FIVE,
        SIX,
        FIVE,
        HIGH_ONE,
        SIX,
        THREE,
    ]),
    Object.freeze([
        FIVE,
        THREE,
        TWO,
        LOW_SIX,
        ONE,
        TWO,
        THREE,
        FIVE,
        SIX,
        HIGH_ONE,
        SIX,
        ONE,
        TWO,
        THREE,
        FIVE,
        HIGH_ONE,
        SIX,
        ONE,
        TWO,
        FIVE,
    ]),
    Object.freeze([
        SIX,
        FIVE,
        SIX,
        HIGH_ONE,
        FIVE,
        THREE,
        FIVE,
        SIX,
        THREE,
        TWO,
        THREE,
        FIVE,
        TWO,
        ONE,
        TWO,
        THREE,
        ONE,
        LOW_SIX,
        ONE,
        TWO,
    ]),
]);

export const CHORDS = Object.freeze({
    hanging: Object.freeze([3 / 8, 9 / 16, 3 / 4, 1, 9 / 8]),
    home: Object.freeze([1 / 4, 1 / 2, 3 / 4, 9 / 8, 5 / 4]),
    minor: Object.freeze([5 / 12, 5 / 8, 3 / 4, 1, 5 / 4]),
    wide: Object.freeze([1 / 3, 1 / 2, 5 / 6, 5 / 4, 3 / 2]),
});

export type ChordName = keyof typeof CHORDS;

const CADENCE: readonly ChordName[] = Object.freeze(['wide', 'minor', 'hanging']);

export function find_chord(step: number, total: number): ChordName {
    assert(step >= 0, 'the step index is negative');
    assert(step < total, 'the step index is out of range');

    return step === total - 1 ? 'home' : at(CADENCE, step % CADENCE.length);
}

export function find_note(stone: number, total: number, tune: number): number {
    assert(stone >= 0, 'the stone index is negative');
    assert(total > 0, 'the number of stones is not positive');
    assert(tune >= 0, 'the tune index is negative');

    const pitches = at(TUNES, tune);
    const place = pitches.length - total + stone;
    const inside = stone < total;
    const pitch = inside ? at(pitches, (place + pitches.length) % pitches.length) : ONE;
    const note = NOTES.indexOf(pitch);
    assert(note >= 0, 'the pitch is not in the list of notes');

    return note;
}

export function find_tune(page: number, total: number): number {
    assert(page >= 0, 'the page index is negative');
    assert(page < total, 'the page index is out of range');
    assert(total > 1, 'the number of pages is less than 2');

    const between = page % (total - 1);
    const tune = between === 0 ? 0 : 1 + (between - 1) % (TUNES.length - 1);
    assert(tune < TUNES.length, 'the tune index is out of range');

    return tune;
}
