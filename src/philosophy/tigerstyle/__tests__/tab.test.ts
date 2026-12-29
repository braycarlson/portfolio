import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import {
    MARKS,
    MARKS_FIRST,
    read_tab,
    ROUND,
    type Tab,
} from '../scenes/zero-technical-debt/tab';
import { find_jump, list_frames } from './chance';

const CREDIT_LONG = (MARKS - MARKS_FIRST) * ROUND;
const PAID_LOOP = 8.6;
const STROKES = 10;

function count({ drawn }: Tab): number {
    assert(drawn.length === MARKS, 'the number of drawn marks is incorrect');

    return drawn.reduce((sum, [from, to]) => sum + to - from, 0);
}

function list_tabs(step: number, seconds: number): readonly Tab[] {
    assert(step >= 0, 'the step index is negative');
    assert(seconds > 0, 'the number of seconds is not positive');

    return list_frames(seconds).map((clock) => read_tab(step, clock));
}

test.each([[0, 'drinks on credit', CREDIT_LONG], [1, 'debt', 6]] as const)(
    'on step %d the amount of %s does not decrease',
    (step, _, seconds) => {
        const tabs = list_tabs(step, seconds);

        for (let index = 1; index < tabs.length; index += 1) {
            const [before, now] = [at(tabs, index - 1), at(tabs, index)];

            expect(count(now)).toBeGreaterThanOrEqual(count(before));
            expect(now.debt).toBeGreaterThanOrEqual(before.debt);
        }

        expect(count(at(tabs, tabs.length - 1))).toBe(MARKS);
    },
);

describe.each([0, 6.2, 17, 31.6, 44.5, 61, CREDIT_LONG])('interest after %d seconds', (seconds) => {
    const start = read_tab(0, seconds);
    const tabs = Object.freeze(list_frames(6).map((clock) => read_tab(1, clock, start)));

    test('does not erase marks and fills the board with 20 marks', () => {
        for (const tab of tabs) {
            for (const [index, [from, to]] of tab.drawn.entries()) {
                expect(from).toBe(0);
                expect(to).toBeGreaterThanOrEqual(at(at(start.drawn, index), 1));
            }
        }

        expect(count(at(tabs, tabs.length - 1))).toBe(MARKS);
    });

    test('is written in 10 consecutive strokes', () => {
        const written = tabs.filter(({ reach }) => reach > 0.99).map(({ mark }) => mark);
        const marks = written.filter((mark, index) => mark !== written[index - 1]);
        const first = at(marks, 0);

        expect(marks).toEqual(Array.from({ length: STROKES }, (_, index) => first + index));
        expect(first).toBeLessThanOrEqual(count(start));
        expect(first + STROKES).toBeLessThanOrEqual(MARKS);
    });
});

test('the debt grows at an increasing rate until it reaches 1', () => {
    const debts = list_tabs(1, 9).map(({ debt }) => debt);
    const full = debts.indexOf(1);

    expect(at(debts, 0)).toBe(0);
    expect(full).toBeGreaterThan(60);

    for (let index = 40; index < full - 1; index += 1) {
        const [before, now, after] = [at(debts, index - 1), at(debts, index), at(debts, index + 1)];

        expect(after - now).toBeGreaterThan(now - before);
    }

    expect(debts.slice(full).every((debt) => debt === 1)).toBe(true);
});

describe.each([[0, 'credit', 24], [2, 'paid', PAID_LOOP * 2]] as const)(
    'the tab on step %d (%s)',
    (step, _, seconds) => {
        test('the marks change only while the arm reaches the board', () => {
            const tabs = list_tabs(step, seconds);

            for (let index = 1; index < tabs.length; index += 1) {
                const [before, now] = [at(tabs, index - 1), at(tabs, index)];
                const [last, next] = [at(before.drawn, now.mark), at(now.drawn, now.mark)];
                const wrote = last.some((end, side) => end !== next[side]);
                const starts = now.drawn.every(([from, to]) => from === to);

                if (starts) continue;

                if (wrote) expect(Math.min(before.reach, now.reach)).toBeGreaterThan(0.99);
            }
        });

        test('the arms move without jumps', () => {
            const jump = find_jump(seconds, (clock) => {
                const { drink, reach, shrug, sweep } = read_tab(step, clock);

                return [drink, reach, shrug, sweep];
            });

            expect(jump).toBeLessThan(0.06);
        });
    },
);

test('a mark is wiped off only after the coin has landed', () => {
    for (const { coin, drawn } of list_tabs(2, PAID_LOOP)) {
        const wiped = Math.max(...drawn.map(([from]) => from));

        if (wiped > 0) expect(coin).toBeGreaterThan(1);
    }

    const last = read_tab(2, PAID_LOOP - 0.01);

    expect(count(last)).toBe(0);
});
