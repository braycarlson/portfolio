import { describe, expect, test } from 'bun:test';
import { at } from '@/philosophy/engine/vector';
import { PLAYERS, SONGS } from '../scenes/control-plane/parts';
import {
    LEAVE_SECONDS,
    read_leaving,
    read_score,
    type Flight,
} from '../scenes/control-plane/score';
import { find_jump, FRAME, list_frames } from './chance';

const PAGE_LONG = at(SONGS, 1).every;
const SPRINT_LONG = at(SONGS, 2).every;
const LOOPS = Object.freeze([[0, 7.36], [1, PAGE_LONG], [2, SPRINT_LONG]] as const);

describe.each(LOOPS)('the conductor on step %d', (step, long) => {
    const frames = list_frames(long * 2);

    test('moves without jumps', () => {
        const jump = find_jump(long * 2, (clock) => {
            const score = read_score(step, clock);
            const { along, checking, high, nod, rest, sheet, staff } = score;
            const pen = [along * checking, staff * checking / PLAYERS];

            return [...pen, checking, high, nod, rest, sheet, ...score.plays];
        });

        expect(jump).toBeLessThan(0.21);
    });

    test('the flights of the sounds only move forward', () => {
        for (let index = 1; index < frames.length; index += 1) {
            const [before, now] = [at(frames, index - 1), at(frames, index)];
            const [last, next] = [read_score(step, before), read_score(step, now)];

            for (const [player, { from, to }] of next.flights.entries()) {
                expect(to).toBeGreaterThanOrEqual(from);
                expect(from).toBeGreaterThanOrEqual(0);

                if (to > 0.5) expect(to).toBeGreaterThanOrEqual(at(last.flights, player).to);
            }
        }
    });
});

describe('the cues for single players', () => {
    test('call one player at a time and each player equally often', () => {
        const calls = Array.from({ length: PLAYERS }, () => 0);

        for (let cue = 0; cue < PLAYERS * 4; cue += 1) {
            const { strikes } = read_score(0, 1 + cue * 0.92);
            const called = strikes.filter(({ strength }) => strength > 0.999);

            expect(called).toHaveLength(1);

            const { player } = at(called, 0);
            calls[player] = at(calls, player) + 1;

            expect(at(read_score(0, 1.2 + cue * 0.92).plays, player)).toBe(1);
        }

        expect(calls).toEqual(calls.map(() => 4));
    });
});

test('the players start after all staffs are checked', () => {
    for (const clock of list_frames(SPRINT_LONG)) {
        const { fixed, plays, ticks } = read_score(2, clock);

        if (Math.max(...plays) > 0) expect([fixed, ...ticks]).toEqual([1, 1, 1, 1, 1]);
    }
});

test('read_leaving moves a flight forward and shrinks it to zero length', () => {
    const starts: readonly Flight[] = [
        { from: 0, notes: [], pace: 9, to: 4 },
        { from: 7, notes: [], pace: 16, to: 7 },
        { from: 30, notes: [], pace: 30, to: 90 },
    ];

    for (const start of starts) {
        let before = start;

        for (let late = FRAME; late < LEAVE_SECONDS; late += FRAME) {
            const now = read_leaving(start, late);

            expect(now.to).toBeGreaterThan(before.to);
            expect(now.from).toBeGreaterThanOrEqual(before.from);
            expect(now.to - now.from).toBeLessThanOrEqual(before.to - before.from + 1e-9);
            before = now;
        }

        const gone = read_leaving(start, LEAVE_SECONDS);

        expect(gone.to - gone.from).toBeCloseTo(0, 9);
    }
});
