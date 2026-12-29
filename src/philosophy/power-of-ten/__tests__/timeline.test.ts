import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random, type Random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import { find_parts, find_played, find_spot, round_played, type Span } from '../timeline';

const CASES = Object.freeze(Array.from({ length: 60 }, (_, index) => index + 1));
const GAP = 6;
const REACH = 6;

function create_seconds(random: Random): readonly number[] {
    assert(typeof random === 'function', 'a timeline needs a source of chance');

    const total = 1 + Math.floor(5 * random());

    return Array.from({ length: total }, () => 6 + 12 * random());
}

function sum_of(numbers: readonly number[]): number {
    assert(numbers.every(Number.isFinite), 'only numbers can be summed');

    return numbers.reduce((sum, value) => sum + value, 0);
}

function lay_out(seconds: readonly number[], left: number, width: number): readonly Span[] {
    assert(seconds.length > 0, 'the timeline has no steps');
    assert(Number.isFinite(left), 'the timeline starts somewhere');
    assert(width > seconds.length * GAP, 'the timeline is too short for its gaps');

    const room = width - GAP * (seconds.length - 1);

    return seconds.map((length, index) => {
        const before = sum_of(seconds.slice(0, index)) / sum_of(seconds);
        const start = left + room * before + GAP * index;

        return { left: start, right: start + room * length / sum_of(seconds) };
    });
}

describe('the timeline', () => {
    test.each(CASES)('gives every step room for as long as it takes, case %d', (seed) => {
        const seconds = create_seconds(create_random(seed));
        const parts = find_parts(seconds);

        expect(parts).toHaveLength(seconds.length);
        expect(sum_of(parts.map(({ length }) => length))).toBeCloseTo(1, 12);
        expect(at(parts, 0).from).toBe(0);

        for (const [index, { from, length }] of parts.entries()) {
            const end = index + 1 < parts.length ? at(parts, index + 1).from : 1;

            expect(from + length).toBeCloseTo(end, 12);
            expect(length / at(parts, 0).length).toBeCloseTo(at(seconds, index) / at(seconds, 0));
        }
    });

    test.each(CASES)('shows how much of the whole page has been played, case %d', (seed) => {
        const random = create_random(seed);
        const seconds = create_seconds(random);
        const parts = find_parts(seconds);
        const step = Math.floor(random() * seconds.length);
        const share = random();
        const gone = sum_of(seconds.slice(0, step)) + share * at(seconds, step);

        expect(find_played(parts, { share, step })).toBeCloseTo(gone / sum_of(seconds), 12);
    });

    test.each(CASES)('finds the moment under the pointer again, case %d', (seed) => {
        const random = create_random(seed);
        const seconds = create_seconds(random);
        const spans = lay_out(seconds, 200 * random(), 240 + 600 * random());
        const step = Math.floor(random() * seconds.length);
        const { left, right } = at(spans, step);
        const near = 1.01 * REACH / (right - left);
        const share = near + (1 - near) * random();
        const x = left + share * (right - left);
        const found = find_spot(spans, x);
        const ahead = step + 1 < spans.length ? at(spans, step + 1).left - x : Infinity;

        if (ahead > REACH) {
            expect(found.step).toBe(step);
            expect(found.share).toBeCloseTo(share, 9);
        } else {
            expect(found).toEqual({ share: 0, step: step + 1 });
        }
    });

    test.each(CASES)('starts a step at its start when the pointer is near, case %d', (seed) => {
        const random = create_random(seed);
        const seconds = create_seconds(random);
        const spans = lay_out(seconds, 200 * random(), 240 + 600 * random());
        const step = Math.floor(random() * seconds.length);
        const x = at(spans, step).left + REACH * 0.99 * (2 * random() - 1);

        expect(find_spot(spans, x)).toEqual({ share: 0, step });
    });

    test('ends where it ends, however far the pointer is dragged', () => {
        const spans = lay_out([7, 10, 8], 40, 300);

        expect(find_spot(spans, -5000)).toEqual({ share: 0, step: 0 });
        expect(find_spot(spans, 5000)).toEqual({ share: 1, step: 2 });
    });
});

describe('the ball on the timeline', () => {
    const FRAMES = 60;
    const SECONDS = 34;

    test.each([
        { apart: 1.7, changes: 20, handheld: true, pixels: 1000 },
        { apart: 0.5, changes: FRAMES, handheld: false, pixels: 408 },
    ])('moves by less than can be seen (handheld: $handheld)', (screen) => {
        const { apart, changes, handheld, pixels } = screen;
        const total = FRAMES * SECONDS;
        const played = Array.from({ length: total + 1 }, (_, frame) => frame / total);
        const spots = played.map((share) => round_played(share, handheld));
        const errors = spots.map((spot, frame) => Math.abs(spot - at(played, frame)));
        const steps = spots.slice(1).map((spot, index) => spot - at(spots, index));

        expect(Math.max(...errors) * pixels).toBeLessThan(apart / 2);
        expect(at(spots, 0)).toBe(0);
        expect(at(spots, total)).toBe(1);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps) * pixels).toBeLessThan(apart);
        expect(new Set(spots).size / SECONDS).toBeLessThan(changes);
    });
});
