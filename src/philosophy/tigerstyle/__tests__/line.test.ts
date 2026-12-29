import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import {
    join_lines,
    join_takes,
    NEVER,
    read_air,
    read_height,
    read_line,
    read_ready,
    read_swell,
    write_line,
    type Line,
    type Note,
} from '../band/score';

const ROUNDS = 4;
const TRIES = 300;

function create_line(seed: number, every: number): Line {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(every >= 0, 'the loop length is negative');

    const random = create_random(seed);
    const count = 1 + Math.floor(random() * 12);
    const wide = every > 0 ? every : 6;

    return write_line(Array.from({ length: count }, (): Note => ({
        finger: 0,
        force: mix(0.2, 1, random()),
        from: random() * wide * 0.999,
        long: mix(0.05, 0.6, random()),
        pitch: 50 + Math.floor(random() * 30),
    })), every);
}

function unroll({ every, items }: Line): readonly Note[] {
    assert(items.length > 0, 'the list of items is empty');
    assert(every >= 0, 'the loop length is negative');

    const rounds = Array.from({ length: every > 0 ? ROUNDS + 1 : 1 }, (_, round) => round);

    return rounds.flatMap((round) => (
        items.map((note) => ({ ...note, from: note.from + round * every }))
    ));
}

describe.each([['once', 0], ['in a loop', 7.3]] as const)('a line played %s', (_, every) => {
    test('read_line matches the unrolled list of notes', () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const line = create_line(seed, every);
            const random = create_random(seed + 1000);
            const notes = unroll(line);

            for (let count = 0; count < TRIES / 10; count += 1) {
                const time = mix(-2, (every > 0 ? every : 7) * ROUNDS * 0.99, random());
                const begun = notes.filter(({ from }) => from <= time);
                const coming = notes.filter(({ from }) => from > time);
                const reading = read_line(line, time);

                if (begun.length === 0) {
                    expect(reading.late).toBe(NEVER);
                    expect(reading.rested).toBe(NEVER);
                    expect(reading.last.pitch).toBe(at(coming, 0).pitch);
                } else {
                    const last = at(begun, begun.length - 1);
                    expect(reading.last.pitch).toBe(last.pitch);
                    expect(reading.late).toBeCloseTo(time - last.from, 9);
                    expect(reading.rested).toBeCloseTo(
                        Math.max(0, time - last.from - last.long),
                        9,
                    );
                }

                if (coming.length === 0) {
                    expect(reading.soon).toBe(NEVER);
                    expect(reading.next.pitch).toBe(at(begun, begun.length - 1).pitch);
                } else {
                    expect(reading.next.pitch).toBe(at(coming, 0).pitch);
                    expect(reading.soon).toBeCloseTo(at(coming, 0).from - time, 9);
                }
            }
        }
    });

    test('read_height is within the pitch range and has no jumps', () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const line = create_line(seed, every);
            const pitches = line.items.map(({ pitch }) => pitch);
            let before = read_height(line, 0);

            for (let time = 0; time < 15; time += 0.01) {
                const height = read_height(line, time);

                expect(height).toBeGreaterThanOrEqual(Math.min(...pitches) - 1e-9);
                expect(height).toBeLessThanOrEqual(Math.max(...pitches) + 1e-9);
                expect(Math.abs(height - before)).toBeLessThan(5);
                before = height;
            }
        }
    });
});

describe('the breaths of a line', () => {
    const notes = [[0.5, 0.4], [1, 0.9], [2.4, 0.5], [3.05, 1.2], [6, 0.6]] as const;
    const items = notes.map(([from, long]): Note => ({
        finger: 0,
        force: 1,
        from,
        long,
        pitch: 60,
    }));

    test('occur only in rests that are long enough', () => {
        const line = write_line(items, 0);

        expect(line.phrases.map(({ from }) => from)).toEqual([0.5, 2.4, 6]);
        expect(line.phrases.map(({ from, long }) => from + long)).toEqual([1.9, 4.25, 6.6]);

        for (const { from, long } of line.phrases) {
            expect(read_air(line, from)).toBeCloseTo(1, 6);
            expect(read_air(line, from + long - 0.001)).toBeLessThan(0.25);
            expect(read_air(line, from + long / 2)).toBeCloseTo(0.6, 6);
        }
    });

    test('a phrase continues across the end of the loop', () => {
        const [tight, wide] = [write_line(items, 6.2), write_line(items, 9)];

        expect(tight.phrases.map(({ from }) => from)).toEqual([2.4, 6]);
        expect(at(tight.phrases, 1).long).toBeCloseTo(6.2 + 1.9 - 6, 9);
        expect(wide.phrases.map(({ from }) => from)).toEqual([0.5, 2.4, 6]);
        expect(write_line(items.slice(1, 2), 1.05).phrases).toEqual([{ from: 1, long: 1.05 }]);
    });

    test.each([0, 6.2, 9])('read_air changes continuously with a loop of %d seconds', (every) => {
        const line = write_line(items, every);
        let before = read_air(line, 3);

        for (let time = 3; time < 30; time += 0.004) {
            const air = read_air(line, time);

            expect(air).toBeGreaterThanOrEqual(0.2 - 1e-9);
            expect(air).toBeLessThanOrEqual(1 + 1e-9);
            expect(Math.abs(air - before)).toBeLessThan(0.05);
            before = air;
        }
    });
});

describe('join_takes', () => {
    const score = {
        'horn-1': { horn: [[-0.004, 60, 0.5, 0.6], [1, 62, 0.5, 0.7]], other: [[0, 40, 1, 1]] },
        'horn-2': { horn: [[-0.002, 64, 0.5, 0.8, 3]] },
        'horn-3': { other: [[0, 41, 1, 1]] },
    };

    test('joins several clips to one line with their total length', () => {
        const line = join_takes(score, {
            clips: ['horn-1', 'horn-2', 'horn-3'],
            every: 2,
            voice: 'horn',
        });

        expect(line.every).toBe(6);
        expect(line.items).toEqual([
            { finger: 0, force: 0.6, from: 0, long: 0.5, pitch: 60 },
            { finger: 0, force: 0.7, from: 1, long: 0.5, pitch: 62 },
            { finger: 3, force: 0.8, from: 1.998, long: 0.5, pitch: 64 },
        ]);
    });

    test('throws for clips without notes, an unknown clip or a short loop', () => {
        expect(() => join_takes(score, { clips: ['horn-3'], every: 2, voice: 'horn' })).toThrow();
        expect(() => join_takes(score, { clips: ['horn-9'], every: 2, voice: 'horn' })).toThrow();
        expect(() => join_takes(score, { clips: ['horn-1'], every: 0.5, voice: 'horn' })).toThrow();
    });
});

describe('join_lines', () => {
    const last = { finger: 0, force: 1, from: 1.2, long: 0.4, pitch: 58 };
    const first = write_line([{ ...last, from: 0.3 }, last], 0);

    test('reads like the first line and after it like the second line', () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const second = create_line(seed, 7.3);
            const joined = join_lines(first, second, 2);

            for (let time = 2.001; time < 2 + second.every; time += 0.05) {
                const [one, other] = [read_line(joined, time), read_line(second, time - 2)];

                expect(one.next.pitch).toBe(other.next.pitch);
                expect(one.soon).toBeCloseTo(other.soon, 9);
                expect(one.last.pitch).toBe(other.late === NEVER ? last.pitch : other.last.pitch);
            }

            expect(read_line(joined, 1.3).last.pitch).toBe(last.pitch);
            expect(read_line(joined, 1.3).next.pitch).toBe(at(second.items, 0).pitch);
        }
    });

    test('reads the same as the second line after 1 loop', () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const second = create_line(seed, 7.3);
            const joined = join_lines(first, second, 2);

            for (const late of [0.0001, 0.02, 0.4]) {
                const [one, other] = [2 + second.every + late, second.every + late];
                const [before, after] = [read_line(joined, one), read_line(second, other)];

                expect(read_air(joined, one)).toBeCloseTo(read_air(second, other), 6);
                expect(before.last.pitch).toBe(after.last.pitch);
                expect(before.late).toBeCloseTo(after.late, 9);
                expect(before.next.pitch).toBe(after.next.pitch);
                expect(before.rested).toBeCloseTo(after.rested, 9);
                expect(before.soon).toBeCloseTo(after.soon, 9);
            }
        }
    });

    test('throws when the first line loops or has not ended', () => {
        const second = create_line(1, 7.3);

        expect(() => join_lines(first, second, 1)).toThrow();
        expect(() => join_lines(second, first, 9)).toThrow();
    });
});

describe('read_ready', () => {
    const note = { finger: 0, force: 1, from: 3, long: 1, pitch: 60 };
    const line = write_line([note, { ...note, from: 4.2 }, { ...note, from: 9 }], 0);

    test.each([
        ['long before the first note', 0.5, 0],
        ['when the first note sounds', 3, 1],
        ['in the short rest between two notes', 4.1, 1],
        ['in the long rest', 7, 0],
        ['just before the last note', 8.9, 1],
        ['long after the last note', 14, 0],
    ] as const)('returns 1 near a note and 0 in a long rest: %s', (_, time, ready) => {
        expect(read_ready(read_line(line, time), 0.3)).toBeCloseTo(ready, 6);
    });
});

describe('read_swell', () => {
    test.each([0, 7.3])('peaks at each note and fades in the rests, loop length %d', (every) => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const line = create_line(seed, every);
            const notes = unroll(line);
            let before = read_swell(line, 0);

            for (let time = 0; time < 7; time += 0.005) {
                const swell = read_swell(line, time);
                const quiet = [...notes, ...notes.map((note) => (
                    { ...note, from: note.from - every }
                ))].every(({ from, long }) => time < from - 0.3 || time > from + long + 0.7);

                expect(swell).toBeGreaterThanOrEqual(0);
                expect(swell).toBeLessThanOrEqual(1);
                expect(Math.abs(swell - before)).toBeLessThan(0.08);

                if (quiet) expect(swell).toBeLessThan(0.01);

                before = swell;
            }

            for (const { from } of line.items) {
                const seen = [0.05, 0.08, 0.11].map((late) => read_swell(line, from + late));

                expect(Math.max(...seen)).toBeGreaterThan(0.95);
            }
        }
    });
});
