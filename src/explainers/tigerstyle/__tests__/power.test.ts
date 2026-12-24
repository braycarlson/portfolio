import { describe, expect, test } from 'bun:test';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { LETTERS, read_cue, type Cue } from '../scenes/zero-dependencies/power';
import { find_jump, list_frames } from './chance';

const LOOP = 13.8;
const FRAMES = list_frames(LOOP * 2);
const LAMPS = Object.freeze(['amp', 'lens', 'mike'] as const);

function count_lit({ letters }: Cue): number {
    assert(letters.length === LETTERS, 'the sign has sixteen letters');

    return letters.reduce((sum, light) => sum + light, 0);
}

function read_show(clock: number): Cue {
    assert(clock >= 0, 'time ran backwards');

    return read_cue(1, clock);
}

test('the stage is lit before anyone pulls the plug and dark once he has gone', () => {
    for (const clock of list_frames(4)) {
        const [before, after] = [read_cue(0, clock), read_cue(2, clock)];

        expect(count_lit(before)).toBe(LETTERS);
        expect(count_lit(after)).toBe(0);
        expect(LAMPS.map((lamp) => before[lamp])).toEqual([1, 1, 1]);
        expect(LAMPS.map((lamp) => after[lamp])).toEqual([0, 0, 0]);
    }
});

describe('the thief', () => {
    test('moves the plug only while he holds it', () => {
        for (let index = 1; index < FRAMES.length; index += 1) {
            const [before, now] = [at(FRAMES, index - 1), at(FRAMES, index)].map(read_show);

            if (before?.pulled === now?.pulled) continue;

            expect(Math.min(before?.grasp ?? 0, now?.grasp ?? 0)).toBeGreaterThan(0.99);
            expect(Math.min(before?.reach ?? 0, now?.reach ?? 0)).toBeGreaterThan(0.99);
        }
    });

    test('never jumps', () => {
        const jump = find_jump(LOOP * 2, (clock) => {
            const { grasp, pulled, reach } = read_show(clock);

            return [grasp, pulled, reach];
        });

        expect(jump).toBeLessThan(0.11);
    });
});

describe('the lights', () => {
    test('go out after the plug and come back after it', () => {
        for (const clock of list_frames(LOOP)) {
            const cue = read_show(clock);
            const lit = count_lit(cue) === LETTERS && LAMPS.every((lamp) => cue[lamp] === 1);

            if (clock < 1.8) expect(lit).toBe(true);

            if (clock > 12.3) expect(lit).toBe(true);
        }

        for (const clock of list_frames(2.8)) {
            const cue = read_show(6.8 + clock);

            expect(count_lit(cue)).toBe(0);
            expect(LAMPS.map((lamp) => cue[lamp])).toEqual([0, 0, 0]);
        }
    });

    test('are as they were when the loop starts again', () => {
        const [last, first] = [read_show(LOOP - 1e-6), read_show(LOOP)];

        expect(last.letters).toEqual(first.letters);
        expect(last.pulled).toBeCloseTo(first.pulled, 5);
        expect(last.reach).toBeCloseTo(first.reach, 5);
        expect(last.close).toBe(first.close);
    });
});

test('the plug only sparks when it comes out', () => {
    for (const clock of list_frames(LOOP)) {
        const { pulled, spark } = read_show(clock);

        if (pulled === 0) expect(spark).toBeLessThan(1e-9);
    }
});
