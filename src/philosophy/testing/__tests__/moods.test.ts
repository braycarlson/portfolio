import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Mood } from '../engine/moment';
import { DUSK, GLOW, mix_moods, MORNING, NIGHT, STORM, SUNSET } from '../engine/moods';

const CLOSE = 1e-9;
const MOODS = Object.freeze([DUSK, GLOW, MORNING, STORM, SUNSET, NIGHT]);

const PAIRS = Object.freeze(MOODS.flatMap((from) => (
    MOODS.filter((to) => to !== from).map((to) => [from, to] as const)
)));

const SHARES = Object.freeze([0, 0.2, 0.5, 0.9, 1]);

function flatten(mood: Mood): number[] {
    assert(mood.exposure > 0, 'the picture stays black');

    const { sun: _, ...rest } = mood;
    const names = Object.keys(rest).toSorted() as (keyof typeof rest)[];
    const values = names.flatMap((name) => rest[name]);
    assert(values.every(Number.isFinite), 'a mood is made of numbers');

    return values;
}

describe('a mood between two moods', () => {
    test('starts as the first and ends as the second', () => {
        for (const [from, to] of PAIRS) {
            expect(flatten(mix_moods(from, to, 0))).toEqual(flatten(from));

            const ends = flatten(mix_moods(from, to, 1));
            const wanted = flatten(to);
            expect(ends.every((value, index) => Math.abs(value - at(wanted, index)) < CLOSE))
                .toBe(true);
        }
    });

    test('never leaves the space between them', () => {
        for (const [from, to] of PAIRS) {
            const [first, last] = [flatten(from), flatten(to)];

            for (const share of SHARES) {
                const outside = flatten(mix_moods(from, to, share)).filter((value, index) => {
                    const ends = [at(first, index), at(last, index)];

                    if (value < Math.min(...ends) - CLOSE) return true;

                    return value > Math.max(...ends) + CLOSE;
                });

                expect(outside).toEqual([]);
            }
        }
    });

    test('has a sun of the same strength on the whole way', () => {
        for (const [from, to] of PAIRS) {
            for (const share of SHARES) {
                expect(Math.hypot(...mix_moods(from, to, share).sun)).toBeCloseTo(1, 9);
            }
        }
    });
});
