import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { LETTERS, read_cue, type Cue } from '../scenes/zero-dependencies/power';
import { find_jump, list_frames } from './chance';

const LOOP = 13.8;
const FRAMES = list_frames(LOOP * 2);
const LAMPS = Object.freeze(['amp', 'lens', 'mike'] as const);

function count_lit({ letters }: Cue): number {
    assert(letters.length === LETTERS, 'the sign does not have 16 letters');

    return letters.reduce((sum, light) => sum + light, 0);
}

function read_show(clock: number): Cue {
    assert(clock >= 0, 'the clock is negative');

    return read_cue(1, clock);
}

test('the lights are on in the first step and off in the last step', () => {
    for (const clock of list_frames(4)) {
        const [before, after] = [read_cue(0, clock), read_cue(2, clock)];

        expect(count_lit(before)).toBe(LETTERS);
        expect(count_lit(after)).toBe(0);
        expect(LAMPS.map((lamp) => before[lamp])).toEqual([1, 1, 1]);
        expect(LAMPS.map((lamp) => after[lamp])).toEqual([0, 0, 0]);
    }
});

describe('the thief', () => {
    test('the plug moves only while the hand grips it', () => {
        for (let index = 1; index < FRAMES.length; index += 1) {
            const [before, now] = [at(FRAMES, index - 1), at(FRAMES, index)].map(read_show);

            if (before?.pulled === now?.pulled) continue;

            expect(Math.min(before?.grasp ?? 0, now?.grasp ?? 0)).toBeGreaterThan(0.99);
            expect(Math.min(before?.reach ?? 0, now?.reach ?? 0)).toBeGreaterThan(0.99);
        }
    });

    test('the arm, the hand and the plug move without jumps', () => {
        const jump = find_jump(LOOP * 2, (clock) => {
            const { grasp, pulled, reach } = read_show(clock);

            return [grasp, pulled, reach];
        });

        expect(jump).toBeLessThan(0.11);
    });
});

describe('the lights', () => {
    test('turn off after the plug is pulled and on after it is plugged in', () => {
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

    test('have the same state at the end and at the start of the loop', () => {
        const [last, first] = [read_show(LOOP - 1e-6), read_show(LOOP)];

        expect(last.letters).toEqual(first.letters);
        expect(last.pulled).toBeCloseTo(first.pulled, 5);
        expect(last.reach).toBeCloseTo(first.reach, 5);
        expect(last.close).toBe(first.close);
    });
});

test('the plug does not spark while it is in the socket', () => {
    for (const clock of list_frames(LOOP)) {
        const { pulled, spark } = read_show(clock);

        if (pulled === 0) expect(spark).toBeLessThan(1e-9);
    }
});
