import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { ComputerPace } from '../computer_pace';
import { Pace } from '../pace';
import { create_random } from '../random';

import {
    count_changes,
    DETAILS,
    draw,
    FAST,
    find_late,
    find_mean,
    find_middle,
    find_sharp,
    FRAMES_MAX,
    PLAIN,
    play,
    SCREENS,
    since,
    type Computer,
    type Stretch,
} from './player';

const COVERED_MS = 1500;
const EASY_MS = 10;
const ROOM_MS = 15.5;
const SEEDS = 40;

type Rules = Pick<Pace, 'change' | 'detail' | 'note' | 'rest' | 'skip'>;

function disturb(pace: Rules, seed: number, frames: number): number {
    assert(pace.detail > 0, 'the picture has no detail');
    assert(seed > 0, 'chance needs a seed');
    assert(frames < FRAMES_MAX, 'the trouble has no end');

    const random = create_random(seed);
    const refresh = 1000 / Number(SCREENS[seed % SCREENS.length]);
    let least = pace.detail;
    let trouble = 0;

    for (let frame = 0; frame < frames; frame += 1) {
        const lot = random();

        if (frame % 200 === 0) trouble = random();
        if (lot < 0.001) pace.change();
        else if (lot < 0.002) pace.rest();
        else if (lot < 0.01) pace.skip();
        else pace.note(refresh * (random() < trouble ? 1 + Math.ceil(8 * random() ** 3) : 1));

        least = Math.min(least, pace.detail);
    }

    assert(least > 0, 'the picture has no detail');

    return least;
}

function repeat(stretch: Stretch, times: number): readonly Stretch[] {
    assert(times > 0, 'nothing is repeated');
    assert(stretch.seconds > 0, 'the scene takes no time');

    return Array.from({ length: times }, (_, index) => ({ ...stretch, changes: index > 0 }));
}

describe('a computer whose pictures are quick', () => {
    test('never loses detail, whatever holds its frames up', () => {
        for (let seed = 1; seed <= SEEDS; seed += 1) {
            const price = create_random(seed)() * EASY_MS;

            expect(disturb(new ComputerPace(1, () => price), seed, 20_000)).toBe(1);
        }
    });

    test('is not taken for a slow one if a timing is disturbed now and then', () => {
        for (let seed = 1; seed <= SEEDS; seed += 1) {
            const random = create_random(1000 + seed);
            const pace = new ComputerPace(1, () => (random() < 0.1 ? 40 : 1));

            expect(disturb(pace, seed, 20_000)).toBe(1);
        }
    });

    test('is what a phone may be as well', () => {
        for (let seed = 1; seed <= SEEDS; seed += 1) {
            const pace = new Pace(1, true, () => 5);
            pace.expect({ fixed: 1, whole: 5 });

            expect(disturb(pace, seed, 20_000)).toBe(1);
        }
    });

    test.each(SCREENS)('keeps up with %d Hz without being timed', (rate) => {
        const refresh = 1000 / rate;
        const frames = play([{ fixed: 0.2, refresh, seconds: 60, whole: 0.9 * refresh }]);

        expect(find_late(frames, refresh)).toBe(0);
        expect(find_sharp(frames)).toBe(1);
    });

    test.each(SCREENS)('is left alone after the odd late frame at %d Hz', (rate) => {
        const refresh = 1000 / rate;
        const quick = { fixed: 0.2, hiccups: 0.01, refresh, whole: 0.6 * refresh };
        const frames = play([{ ...quick, seconds: 300 }]);

        expect(find_late(frames, refresh)).toBeGreaterThan(0.005);
        expect(find_sharp(frames)).toBe(1);
    });

    test.each([3, 8, 20, 60])('is as sharp after %d seconds behind another window', (seconds) => {
        const pace = new ComputerPace(1, () => 14);

        for (let now = 0; now < 5000; now += PLAIN) pace.note(PLAIN);
        for (let now = 0; now < 1000 * seconds; now += COVERED_MS) pace.note(COVERED_MS);

        expect(pace.detail).toBe(1);

        for (let now = 0; now < 5000; now += PLAIN) {
            pace.note(PLAIN);
            expect(pace.detail).toBe(1);
        }
    });

    test.each([1.25, 1.6, 1.8, 2.2])('is sharp, not quicker than 60 a second (%d)', (excess) => {
        const slow = { fixed: 0.2, refresh: FAST, whole: excess * FAST };
        const frames = play([{ ...slow, seconds: 120 }]);

        expect(find_mean(frames)).toBeLessThan(PLAIN);
        expect(find_sharp(frames)).toBe(1);
    });

    test.each([PLAIN, 100])('is left alone by a clock that only ticks every %d ms', (tick) => {
        const quick = { fixed: 0.2, refresh: FAST, tick, whole: 0.5 * FAST };

        expect(find_sharp(play([{ ...quick, seconds: 60 }]))).toBe(1);
    });

    test('keeps its detail when its window moves to a slower screen', () => {
        const quick = { fixed: 0.2, whole: 0.5 * FAST };

        const frames = play([
            { ...quick, refresh: FAST, seconds: 10 },
            { ...quick, refresh: 1000 / 75, seconds: 230 },
        ]);

        expect(find_sharp(frames)).toBe(1);
    });

    test('keeps its detail after a single long pause', () => {
        const quick = { fixed: 0.2, refresh: FAST, whole: 0.5 * FAST };
        const frames = play([{ ...quick, seconds: 5 }, { ...quick, pause: 900, seconds: 20 }]);

        expect(find_sharp(frames)).toBe(1);
    });
});

describe('a computer whose pictures are almost too slow', () => {
    test.each([11, 12.5, 14, 15])('is sharp at %d ms, with a late frame at times', (whole) => {
        const quick = { fixed: 0.2, hiccups: 0.01, refresh: PLAIN, whole };

        expect(find_sharp(play(repeat({ ...quick, seconds: 30 }, 10)))).toBe(1);
    });

    test.each([11, 14])('is soon as sharp again if none was the reason, at %d ms', (whole) => {
        const busy = { fixed: 0.2, hiccups: 0.12, refresh: PLAIN, whole };

        expect(find_sharp(play(repeat({ ...busy, seconds: 30 }, 20)))).toBeGreaterThan(0.8);
    });

    test.each([30, 40])('keeps its detail at the %d frames a second of a power saver', (rate) => {
        const pace = new ComputerPace(1, () => 14);
        const seen: number[] = [];

        for (let now = 0; now < 120_000; now += 1000 / rate) {
            pace.note(1000 / rate);
            seen.push(pace.detail);
        }

        expect(Math.min(...seen)).toBeGreaterThanOrEqual(0.85);
        expect(seen.filter((detail) => detail < 1).length / seen.length).toBeLessThan(0.02);
    });

    test('gives a little detail up when that is all it takes', () => {
        const pace = new ComputerPace(1, () => 14 * pace.detail ** 2);

        for (let now = 0; now < 20_000; now += PLAIN) {
            pace.note(14 * pace.detail ** 2 > 12 ? 1.5 * PLAIN : PLAIN);
        }

        expect(pace.detail).toBe(0.85);
    });
});

describe('a computer whose pictures are too slow', () => {
    test.each([20, 27, 33, 45, 60])('comes to 60 a second at %d ms', (whole) => {
        const slow = { fixed: 0.15, refresh: PLAIN, whole };
        const later = since(play([{ ...slow, seconds: 120 }]), 2);
        const best = DETAILS.find((detail) => draw(slow, detail) <= ROOM_MS);

        expect(find_mean(later)).toBeLessThan(1.01 * PLAIN);
        expect(find_middle(later)).toBeGreaterThanOrEqual(Number(best));
    });

    test.each([20, 27, 33, 45, 60])('does so if it waits for each picture (%d ms)', (whole) => {
        const slow = { fixed: 0.15, queue: 0, refresh: PLAIN, whole };
        const later = since(play([{ ...slow, seconds: 120 }]), 2);

        expect(find_mean(later)).toBeLessThan(1.02 * PLAIN);
    });

    test('settles at once in a scene that is far heavier', () => {
        const frames = play([
            { fixed: 0.2, refresh: FAST, seconds: 5, whole: 0.5 * FAST },
            { fixed: 0.15, refresh: FAST, seconds: 60, whole: 60 },
        ]);

        expect(find_mean(since(frames, 7))).toBeLessThan(1.05 * PLAIN);
    });

    test.each([PLAIN, 100])('is seen by a clock that ticks every %d ms', (tick) => {
        const slow = { fixed: 0.15, refresh: FAST, tick, whole: 60 };

        expect(find_mean(since(play([{ ...slow, seconds: 60 }]), 4))).toBeLessThan(PLAIN);
    });

    test.each([
        [12, 30, 0.4],
        [20, 30, 0.4],
        [20, 30, 1.5],
        [30, 75, 0.4],
        [45, 70, 1.5],
    ])('changes seldom if it takes %d to %d ms in turn', (quick, slow, seconds) => {
        const uneven = Array.from({ length: Math.round(120 / seconds) }, (_, turn) => (
            { fixed: 0.05, refresh: PLAIN, seconds, whole: turn % 2 === 0 ? slow : quick }
        ));

        const frames = play(uneven);
        expect(count_changes(frames)).toBeLessThan(16);
        expect(count_changes(since(frames, 60))).toBeLessThanOrEqual(6);
    });

    test('is sharp in the next scene after a time of uneven load', () => {
        const calm = { fixed: 0.05, refresh: PLAIN, whole: 8 };

        const uneven = Array.from({ length: 100 }, (_, turn) => (
            { ...calm, seconds: 0.6, whole: turn % 2 === 0 ? 40 : 16 }
        ));

        const frames = play([...uneven, { ...calm, changes: true, seconds: 20 }]);
        expect(find_sharp(since(frames, 50))).toBeLessThan(1);
        expect(find_sharp(since(frames, 61))).toBe(1);
    });

    test('is sharp soon after another program lets go of the graphics chip', () => {
        const calm: Computer = { fixed: 0.1, refresh: PLAIN, whole: 8 };

        const frames = play([
            { ...calm, seconds: 10 },
            { ...calm, seconds: 60, whole: 40 },
            { ...calm, seconds: 60 },
        ]);

        const during = frames.filter(({ now }) => now > 13_000 && now < 70_000);

        expect(find_mean(during)).toBeLessThan(1.02 * PLAIN);
        expect(find_middle(during)).toBeLessThan(1);
        expect(find_sharp(since(frames, 90))).toBe(1);
    });

    test.each([600, 1500, 3000])('is seen in a new scene after %d late frames', (frames) => {
        const heavy = { fixed: 0, refresh: PLAIN, whole: 120 };
        let price = 12;
        const pace = new ComputerPace(1, () => price * pace.detail ** 2);

        for (let frame = 0; frame < frames; frame += 1) {
            pace.note(frame % 3 === 2 ? 2 * PLAIN : PLAIN);
        }

        pace.change();
        price = heavy.whole;

        for (let now = 0; now < 3000; now += PLAIN) {
            pace.note(PLAIN * Math.ceil(draw(heavy, pace.detail) / PLAIN));
        }

        expect(draw(heavy, pace.detail)).toBeLessThan(PLAIN);
    });

    test('gets its detail back once it is quicker', () => {
        const frames = play([
            { fixed: 0.2, refresh: PLAIN, seconds: 4, whole: 40 },
            { fixed: 0.2, refresh: PLAIN, seconds: 56, whole: 7 },
        ]);

        expect(find_sharp(since(frames, 1))).toBeLessThan(1);
        expect(find_sharp(since(frames, 8))).toBe(1);
    });

    test('is sharp within a second in a scene that is lighter', () => {
        const frames = play([
            { fixed: 0.1, refresh: PLAIN, seconds: 60, whole: 40 },
            { changes: true, fixed: 0.1, refresh: PLAIN, seconds: 20, whole: 6 },
        ]);

        expect(find_sharp(since(frames, 30))).toBeLessThan(1);
        expect(find_sharp(since(frames, 61))).toBe(1);
    });

    test('keeps its detail if softer pictures would take as long', () => {
        const busy = { fixed: 1, refresh: PLAIN, whole: 1.5 * PLAIN };

        expect(find_sharp(play([{ ...busy, seconds: 240 }]))).toBe(1);
    });

    test('goes as low as it may and no lower', () => {
        const dull = { fixed: 0.02, refresh: PLAIN, seconds: 120, whole: 900 };
        const frames = play([dull], { top: 0.5 });

        expect(Math.min(...frames.map(({ detail }) => detail))).toBe(0.15);
        expect(frames.at(-1)?.detail).toBe(0.15);
    });

    test.each([0.1, 0.3, 0.6, 0.9])('wastes no detail with %d of the time fixed', (fixed) => {
        const slow = { fixed, refresh: PLAIN, whole: 300 };
        const later = since(play([{ ...slow, seconds: 240 }]), 20);
        const least = Math.max(PLAIN, draw(slow, 0.3));

        expect(find_mean(later)).toBeLessThan(1.3 * least);
    });

    test('is timed seldom', () => {
        let count = 0;

        const pace = new ComputerPace(1, () => {
            count += 1;

            return 40 * pace.detail ** 2;
        });

        for (let now = 0; now < 60_000; now += PLAIN) {
            pace.note(PLAIN * Math.ceil(40 * pace.detail ** 2 / PLAIN));
        }

        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(20);
    });
});
