import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { FrameClock } from '../clock';
import { create_random } from '../random';
import { at } from '../vector';

interface Run {
    readonly gaps: readonly number[];
    readonly steps: readonly number[];
    readonly strays: readonly number[];
}

function create_times(rate: number, total: number, skips = 0): number[] {
    assert(rate > 0, 'the refresh rate is not positive');
    assert(skips < 1, 'the share of skipped frames is not less than 1');
    assert(total > 1, 'the number of times is less than 2');

    const chance = create_random(3);
    let time = 1000;

    return Array.from({ length: total }, () => {
        time += (chance() < skips ? 2 : 1) * 1000 / rate;

        return time;
    });
}

function run(times: readonly number[]): Run {
    assert(times.length > 1, 'the list has fewer than 2 times');

    const clock = new FrameClock(at(times, 0));
    let even = at(times, 0);

    const rows = times.slice(1).map((now, index) => {
        const step = clock.advance(now);
        even += step;

        return { gap: now - at(times, index), step, stray: Math.abs(even - now) };
    });

    return {
        gaps: rows.map(({ gap }) => gap),
        steps: rows.map(({ step }) => step),
        strays: rows.map(({ stray }) => stray),
    };
}

describe('the steps of a FrameClock', () => {
    for (const rate of [60, 75, 120, 144, 165, 240]) {
        test(`each step is close to the refresh interval at ${rate} Hz`, () => {
            const { gaps, steps } = run(create_times(rate, 900).map(Math.round));
            const settled = steps.slice(60);
            const off = Math.max(...settled.map((step) => Math.abs(step * rate / 1000 - 1)));
            const off_before = Math.max(...gaps.map((gap) => Math.abs(gap * rate / 1000 - 1)));

            expect(off).toBeLessThan(0.025);
            expect(off).toBeLessThan(0.65 * off_before);
        });
    }

    test('the step after a skipped refresh is 2 refresh intervals long', () => {
        const times = create_times(144, 900, 0.05);
        const { steps } = run(times.map(Math.round));
        const refreshes = times.slice(1).map((now, index) => (now - at(times, index)) * 0.144);

        for (const [index, step] of steps.entries()) {
            if (index > 60) expect(step * 0.144).toBeCloseTo(at(refreshes, index), 1);
        }

        expect(refreshes.some((count) => count > 1.9)).toBeTrue();
    });
});

describe('the accumulated time of a FrameClock', () => {
    test('deviates from the real time by at most 2 ms', () => {
        for (const rate of [48, 60, 144, 360]) {
            const { strays } = run(create_times(rate, 2000, 0.02).map(Math.round));

            expect(Math.max(...strays)).toBeLessThanOrEqual(2);
        }
    });

    test('the steps adapt to a screen with a different refresh rate', () => {
        const fast = create_times(144, 600).map(Math.round);
        const slow = create_times(75, 600).map((time) => Math.round(time + at(fast, 599)));
        const { steps, strays } = run([...fast, ...slow]);

        for (const step of steps.slice(640)) expect(step).toBeCloseTo(1000 / 75, 0);

        expect(Math.max(...strays)).toBeLessThanOrEqual(2);
    });

    test('a pause of several seconds is covered by one step', () => {
        const times = create_times(144, 200);
        const later = times.map((time) => time + 9000);
        const { steps, strays } = run([...times, ...later]);

        expect(Math.max(...steps)).toBeGreaterThan(7000);
        expect(Math.max(...strays)).toBeLessThanOrEqual(2);
    });

    test('the steps equal the measured gaps for a clock with a resolution of 100 ms', () => {
        const times = create_times(144, 900).map((time) => Math.floor(time / 100) * 100);
        const { gaps, steps } = run(times);

        expect(steps).toEqual([...gaps]);
    });
});
