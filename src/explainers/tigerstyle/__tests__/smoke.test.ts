import { describe, expect, test } from 'bun:test';
import { add, at, distance, scale, type Vector } from '@/explainers/engine/vector';
import { read_puffs, SOURCE_NONE } from '../engine/smoke';
import type { Source } from '../engine/ribbon';

const HERE: Vector = Object.freeze([4, 9, -2] as const);
const LIT: Source = Object.freeze({ breath: 0.8, from: HERE, push: [0, 1, 0] } as const);
const MOVED: Source = Object.freeze({ ...LIT, breath: 1, from: add(HERE, [0.9, 0.2, 0]) });
const PUFF_LONGEST = 0.02 + 1e-9;

describe('the puffs of one frame', () => {
    test.each([1 / 240, 1 / 60, 1 / 30, 0.1])('last %d s together, each a moment', (spent) => {
        const puffs = read_puffs(LIT, MOVED, spent, 12);
        const [first, last] = [at(puffs, 0), at(puffs, puffs.length - 1)];

        expect(puffs.reduce((sum, puff) => sum + puff.spent, 0)).toBeCloseTo(spent, 9);
        expect(Math.max(...puffs.map((puff) => puff.spent))).toBeLessThan(PUFF_LONGEST);
        expect(last.time).toBeCloseTo(12, 9);
        expect(first.time - first.spent).toBeCloseTo(12 - spent, 9);
    });

    test('follow a cigarette that moves without leaving a gap', () => {
        const spent = 0.1;
        const puffs = read_puffs(LIT, MOVED, spent, 12);
        const stride = distance(LIT.from, MOVED.from) / puffs.length;
        let before = LIT.from;

        for (const { source } of puffs) {
            expect(distance(before, source.from)).toBeCloseTo(stride, 9);
            before = source.from;
        }

        expect(distance(before, MOVED.from)).toBeLessThan(1e-9);
    });

    test('never draw a line to a cigarette that was lit somewhere else', () => {
        const far = { ...LIT, from: add(HERE, scale([1, 0, 0], 30)) };

        for (const last of [SOURCE_NONE, far]) {
            const places = read_puffs(last, LIT, 0.1, 12).map(({ source }) => source.from);

            expect(Math.max(...places.map((place) => distance(place, HERE)))).toBe(0);
        }
    });
});
