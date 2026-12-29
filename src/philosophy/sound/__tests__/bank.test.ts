import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { render_sound } from '../bank';
import { describe_sound, SOUNDS, type SoundId, type SoundName } from '../catalog';
import { measure_loudness } from '../loudness';
import { find_peak, SAMPLE_RATE } from '../samples';
import { NOTES, TONIC_HERTZ } from '../tuning';
import { find_pitch, measure_powers, share_of } from './spectrum';

const HARSH_MAX = 0.15;
const LOOPS: readonly SoundName[] = Object.freeze(['air', 'grind', 'still', 'stream', 'tone']);
const PADDED = 2 ** 18;
const PIECES: readonly SoundName[] = Object.freeze(['shard']);
const ROOMS: readonly SoundName[] = Object.freeze(['room']);

const HITS = SOUNDS.filter(({ name }) => ![...LOOPS, ...ROOMS].includes(name));
const NAMED = Object.freeze(SOUNDS.map((sound) => [name_of(sound), sound] as const));
const NOTE_NUMBERS = Object.freeze(NOTES.map((_, note) => note));
const RENDERED = Object.freeze(SOUNDS.map((sound) => render_sound(sound)));

function name_of({ index, name }: SoundId): string {
    assert(index >= 0, 'the sound index is negative');
    assert(name.length > 0, 'the sound name is empty');

    return `${name} ${index}`;
}

function read({ index, name }: SoundId): Float32Array {
    assert(index >= 0, 'the sound index is negative');
    assert(name.length > 0, 'the sound name is empty');

    const place = SOUNDS.findIndex((sound) => sound.name === name) + index;
    const samples = RENDERED[place];
    assert(samples !== undefined, 'the sound is not rendered');

    return samples;
}

describe('a rendered sound', () => {
    test.each(NAMED)('%s has a peak below 0.95 and no DC offset', (_, sound) => {
        const samples = read(sound);
        const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;

        expect(samples.every(Number.isFinite)).toBe(true);
        expect(find_peak(samples)).toBeLessThan(0.95);
        expect(Math.abs(mean)).toBeLessThan(1e-3);
    });

    test('has the loudness from the catalog', () => {
        for (const sound of SOUNDS) {
            const { loudness } = describe_sound(sound.name);

            if (loudness === null) continue;

            expect(measure_loudness(read(sound))).toBeCloseTo(loudness, 2);
        }
    });

    test('starts and ends with silence', () => {
        for (const sound of HITS) {
            const samples = read(sound);

            expect(samples[0]).toBeCloseTo(0, 6);
            expect(find_peak(samples.slice(-240))).toBeLessThan(1e-5);
        }
    });

    test('a loop has no discontinuity at its seam', () => {
        for (const name of LOOPS) {
            const samples = read({ index: 0, name });
            const steps = samples.slice(1).map((sample, index) => sample - (samples[index] ?? 0));
            const seam = (samples[0] ?? 0) - (samples[samples.length - 1] ?? 0);

            expect(Math.abs(seam)).toBeLessThanOrEqual(find_peak(steps));
        }
    });

    test('is identical when it is rendered again', () => {
        for (const { index, name } of [at(HITS, 0), at(HITS, HITS.length - 1)]) {
            expect([...render_sound({ index, name })]).toEqual([...read({ index, name })]);
        }
    });

    test('has little power between 2 and 5 kHz, except for the quiet shards', () => {
        for (const sound of HITS) {
            const share = share_of(measure_powers(read(sound)), 2000, 5000);

            if (PIECES.includes(sound.name)) {
                expect(describe_sound(sound.name).loudness).toBeLessThan(-36);
            } else {
                expect(share).toBeLessThan(HARSH_MAX);
            }
        }
    });

    test('is quieter in its second half and lasts at most 6 seconds', () => {
        for (const sound of HITS) {
            const samples = read(sound);
            const half = Math.floor(samples.length / 2);
            const early = find_peak(samples.slice(0, half));

            expect(find_peak(samples.slice(half))).toBeLessThan(0.45 * early);
            expect(samples.length / SAMPLE_RATE).toBeLessThanOrEqual(6);
        }
    });
});

describe('a note', () => {
    test.each(NOTE_NUMBERS)('number %d is within 5 cents of its pitch', (note) => {
        const wanted = TONIC_HERTZ * at(NOTES, note);
        const powers = measure_powers(read({ index: note, name: 'note' }), PADDED);
        const pitch = find_pitch(powers, 0.7 * wanted, 1.4 * wanted);

        expect(Math.abs(1200 * Math.log2(pitch / wanted))).toBeLessThan(5);
    });

    test('the bowl is within 3 cents of the octave above the tonic', () => {
        const powers = measure_powers(read({ index: 0, name: 'bowl' }), 2 * PADDED);
        const pitch = find_pitch(powers, 300, 700);

        expect(Math.abs(1200 * Math.log2(pitch / (2 * TONIC_HERTZ)))).toBeLessThan(3);
    });
});
