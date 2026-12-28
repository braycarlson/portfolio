import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Pace, type Price } from '../pace';
import { create_random } from '../random';

const DETAILS = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.3]);
const FAST = 1000 / 144;
const FRAMES_MAX = 100_000;
const FULL = 0.9;
const HICCUP_REFRESHES = 3;
const PLAIN = 1000 / 60;
const SCREENS = Object.freeze([60, 75, 120, 144, 240]);

interface Computer {
    readonly fixed: number;
    readonly hiccups?: number;
    readonly queue?: number;
    readonly refresh: number;
    readonly tick?: number;
    readonly whole: number;
}

interface Frame {
    readonly detail: number;
    readonly now: number;
    readonly stall: number;
}

interface Stretch extends Computer {
    readonly pause?: number;
    readonly seconds: number;
}

function draw({ fixed, whole }: Computer, detail: number): number {
    assert(fixed <= 1, 'the fixed part is a share of the whole');
    assert(whole > 0, 'drawing takes time');
    assert(detail > 0, 'there is nothing to draw');

    return whole * (fixed + (1 - fixed) * detail * detail);
}

function find_late(frames: readonly Frame[], refresh: number): number {
    assert(frames.length > 0, 'there are no frames');
    assert(refresh > 0, 'the screen shows nothing');

    const late = frames.filter(({ stall }) => stall > 1.5 * refresh).length / frames.length;
    assert(late <= 1, 'more frames are late than there are');

    return late;
}

function find_mean(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    return frames.reduce((sum, { stall }) => sum + stall, 0) / frames.length;
}

function find_middle(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    const details = frames.map(({ detail }) => detail).sort((left, right) => left - right);
    const middle = details[details.length >> 1];
    assert(middle !== undefined, 'there is no frame in the middle');

    return middle;
}

function find_sharp(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    return frames.filter(({ detail }) => detail === 1).length / frames.length;
}

function find_price({ fixed, whole }: Computer): Price {
    assert(fixed <= 1, 'the fixed part is a share of the whole');
    assert(whole > 0, 'drawing takes time');

    return { fixed: whole * fixed, whole: whole * (1 - fixed) };
}

function play(
    stretches: readonly Stretch[],
    top = 1,
    price: Price | null = null,
): readonly Frame[] {
    assert(stretches.length > 0, 'there is nothing to play');
    assert(top > 0, 'the picture has no detail');
    assert(price?.fixed !== Infinity, 'the picture is never done');

    const pace = new Pace(top);

    if (price) pace.expect(price);

    const random = create_random(stretches.length);
    const frames: Frame[] = [];
    let done = 0;
    let now = 0;
    let read = 0;
    let until = 0;

    for (const { hiccups = 0, pause = 0, queue = 1, seconds, ...computer } of stretches) {
        const { refresh, tick } = computer;
        until += seconds * 1000;

        if (pause > 0) pace.note(pause);

        for (let guard = 0; guard < FRAMES_MAX; guard += 1) {
            if (now >= until) break;

            const { detail } = pace;
            const extra = random() < hiccups ? HICCUP_REFRESHES * refresh : 0;
            done = Math.max(done, now) + draw(computer, detail) + extra;
            const waits = Math.ceil((done - now) / refresh - queue - 1e-6);
            const stall = Math.max(1, waits) * refresh;
            now += stall;
            const clock = tick === undefined ? now : tick * Math.floor(now / tick);
            pace.note(clock - read);
            read = clock;
            frames.push({ detail, now, stall });
        }
    }

    return frames;
}

function since(frames: readonly Frame[], seconds: number): readonly Frame[] {
    assert(frames.length > 0, 'there are no frames');
    assert(seconds >= 0, 'time starts at zero');

    return frames.filter(({ now }) => now > seconds * 1000);
}

describe('how sharp the picture is', () => {
    test.each(SCREENS)('a computer that keeps up with %d Hz is left alone', (rate) => {
        const refresh = 1000 / rate;
        const frames = play([{ fixed: 0.2, refresh, seconds: 60, whole: 0.9 * refresh }]);

        expect(find_late(frames, refresh)).toBe(0);
        expect(find_sharp(frames)).toBe(1);
    });

    test.each(SCREENS)('the odd late frame at %d Hz goes unanswered', (rate) => {
        const refresh = 1000 / rate;
        const quick = { fixed: 0.2, refresh, whole: 0.6 * refresh };
        const frames = play([{ ...quick, hiccups: 0.01, seconds: 300 }]);

        expect(find_late(frames, refresh)).toBeGreaterThan(0.005);
        expect(find_sharp(frames)).toBeGreaterThan(0.99);
    });

    test('a computer slightly too slow for a fast screen gives up a little detail', () => {
        const slow = { fixed: 0.2, refresh: FAST, whole: 1.25 * FAST };
        const frames = play([{ ...slow, seconds: 120 }]);

        expect(find_late(frames, FAST)).toBeGreaterThan(0);
        expect(find_late(since(frames, 10), FAST)).toBeLessThan(0.02);
        expect(Math.min(...frames.map(({ detail }) => detail))).toBeGreaterThan(0.7);
    });

    test.each([1.6, 1.7, 1.8])('at %d times the time of a fast screen sharpness wins', (excess) => {
        const slow = { fixed: 0.6, refresh: FAST, whole: excess * FAST };
        const frames = play([{ ...slow, seconds: 120 }]);
        const later = since(frames, 5);

        expect(Math.min(...frames.map(({ detail }) => detail))).toBeGreaterThan(0.7);
        expect(find_mean(later)).toBeLessThan(PLAIN);
        expect(find_sharp(later)).toBeGreaterThan(0.95);
    });

    test('a computer that gave up on a fast screen tries again later', () => {
        const frames = play([
            { fixed: 0.6, refresh: FAST, seconds: 10, whole: 1.7 * FAST },
            { fixed: 0.2, refresh: FAST, seconds: 140, whole: 1.25 * FAST },
        ]);

        const between = frames.filter(({ now }) => now > 12_000 && now < 40_000);

        expect(find_late(between, FAST)).toBeGreaterThan(0.1);
        expect(find_late(since(frames, 100), FAST)).toBeLessThan(0.02);
    });

    test.each([20, 27, 33, 45, 60])('a computer that needs %d ms comes to 60 a second', (whole) => {
        const slow = { fixed: 0.15, refresh: PLAIN, whole };
        const later = since(play([{ ...slow, seconds: 120 }]), 4);
        const best = DETAILS.find((detail) => draw(slow, detail) <= 1.04 * PLAIN);

        expect(find_mean(later)).toBeLessThan(1.05 * PLAIN);
        expect(find_middle(later)).toBe(Number(best));
    });

    test.each([20, 27, 33, 45, 60])('so does one that waits for each picture (%d ms)', (whole) => {
        const slow = { fixed: 0.15, queue: 0, refresh: PLAIN, whole };
        const later = since(play([{ ...slow, seconds: 120 }]), 8);

        expect(find_mean(later)).toBeLessThan(1.1 * PLAIN);
    });

    test('a scene that is far heavier on a fast screen settles within four seconds', () => {
        const frames = play([
            { fixed: 0.2, refresh: FAST, seconds: 5, whole: 0.5 * FAST },
            { fixed: 0.15, refresh: FAST, seconds: 60, whole: 60 },
        ]);

        expect(find_mean(since(frames, 9))).toBeLessThan(1.05 * PLAIN);
    });

    test.each([PLAIN, 100])('a clock that only ticks every %d ms changes nothing', (tick) => {
        const quick = { fixed: 0.2, refresh: FAST, tick, whole: 0.5 * FAST };

        expect(find_sharp(play([{ ...quick, seconds: 60 }]))).toBe(1);
    });

    test.each([PLAIN, 100])('a clock that ticks every %d ms shows a slow computer', (tick) => {
        const slow = { fixed: 0.15, refresh: FAST, tick, whole: 60 };
        const frames = play([{ ...slow, seconds: 60 }]);

        expect(find_mean(since(frames, 12))).toBeLessThan(1.1 * PLAIN);
    });

    test('a computer that starts slowly gets its detail back', () => {
        const frames = play([
            { fixed: 0.2, refresh: FAST, seconds: 4, whole: 2.4 * FAST },
            { fixed: 0.2, refresh: FAST, seconds: 56, whole: 0.4 * FAST },
        ]);

        expect(find_sharp(since(frames, 1))).toBeLessThan(1);
        expect(find_late(since(frames, 12), FAST)).toBe(0);
        expect(find_sharp(since(frames, 12))).toBe(1);
    });

    test('a page held up by something other than drawing keeps its detail', () => {
        const busy = { fixed: 1, refresh: PLAIN, whole: 1.5 * PLAIN };
        const frames = play([{ ...busy, seconds: 240 }]);

        expect(find_sharp(since(frames, 5))).toBeGreaterThan(0.95);
    });

    test('a window moved to a slower screen keeps its detail', () => {
        const quick = { fixed: 0.2, whole: 0.5 * FAST };

        const frames = play([
            { ...quick, refresh: FAST, seconds: 10 },
            { ...quick, refresh: 1000 / 75, seconds: 230 },
        ]);

        expect(find_sharp(since(frames, 14))).toBe(1);
    });

    test('a single long pause changes nothing', () => {
        const quick = { fixed: 0.2, refresh: FAST, whole: 0.5 * FAST };
        const frames = play([{ ...quick, seconds: 5 }, { ...quick, pause: 900, seconds: 20 }]);

        expect(find_sharp(frames)).toBe(1);
    });

    test('a very slow computer goes as low as it may and no lower', () => {
        const frames = play([{ fixed: 0.02, refresh: PLAIN, seconds: 120, whole: 900 }], 0.5);

        expect(Math.min(...frames.map(({ detail }) => detail))).toBe(0.15);
        expect(frames.at(-1)?.detail).toBe(0.15);
    });

    test.each([0.1, 0.3, 0.6, 0.9])('no detail is wasted with %d of the time fixed', (fixed) => {
        const slow = { fixed, refresh: PLAIN, whole: 300 };
        const later = since(play([{ ...slow, seconds: 240 }]), 20);
        const least = Math.max(PLAIN, draw(slow, 0.3));
        const most = Math.max(...later.map(({ detail }) => draw(slow, detail)));

        expect(find_mean(later)).toBeLessThan(1.25 * least);
        expect(most).toBeLessThan(1.6 * least);
    });
});

describe('how sharp the first picture is', () => {
    const prices = [0.5, 6, 12, 16, 20, 27, 40, 60, 90, 140].flatMap((whole) => (
        [0.02, 0.15, 0.4].map((fixed) => ({ fixed, refresh: PLAIN, whole }))
    ));

    test.each(prices)('is the sharpest that is done in time ($whole ms, $fixed)', (computer) => {
        const pace = new Pace(1);
        pace.expect(find_price(computer));
        const best = DETAILS.find((detail) => draw(computer, detail) <= FULL * PLAIN);

        if (best === undefined) {
            const least = draw(computer, 0.3);
            expect(draw(computer, pace.detail)).toBeLessThanOrEqual(1.25 * least);
        } else {
            expect(pace.detail).toBe(best);
        }
    });

    test.each([20, 33, 60, 90])('no picture is late on a computer that needs %d ms', (whole) => {
        const slow = { fixed: 0.05, refresh: PLAIN, whole };
        const frames = play([{ ...slow, seconds: 1.9 }], 1, find_price(slow));
        expect(find_late(frames, PLAIN)).toBe(0);
    });

    test.each([90, 120, 144])('a slow phone with %d Hz runs evenly from the start', (rate) => {
        const slow = { fixed: 0.05, refresh: 1000 / rate, whole: 40 };
        const frames = play([{ ...slow, seconds: 60 }], 1, find_price(slow));
        expect(find_late(frames, PLAIN)).toBeLessThan(0.02);
        expect(find_mean(frames)).toBeLessThan(1.05 * PLAIN);
        expect(find_middle(frames)).toBeGreaterThanOrEqual(0.44);
    });

    test('a wrong guess is made good', () => {
        const quick = { fixed: 0.1, refresh: PLAIN, whole: 6 };
        const shy = play([{ ...quick, seconds: 40 }], 1, { fixed: 0, whole: 90 });
        expect(find_sharp(since(shy, 20))).toBe(1);

        const slow = { fixed: 0.1, refresh: PLAIN, whole: 60 };
        const bold = play([{ ...slow, seconds: 20 }], 1, { fixed: 0, whole: 1 });
        expect(find_mean(since(bold, 4))).toBeLessThan(1.05 * PLAIN);
    });
});

describe('a try for a sharper picture', () => {
    test('that fails costs a handful of late pictures', () => {
        const slow = { fixed: 0.05, queue: 0, refresh: PLAIN, whole: 60 };
        const frames = play([{ ...slow, seconds: 120 }], 1, find_price(slow));
        const best = DETAILS.find((detail) => draw(slow, detail) <= PLAIN);
        const tries = frames.filter(({ detail }) => detail > Number(best));
        const begun = tries.filter((frame) => {
            const before = frames[frames.indexOf(frame) - 1];

            return before !== undefined && before.detail <= Number(best);
        });

        expect(begun.length).toBeGreaterThan(1);
        expect(begun.length).toBeLessThan(10);
        expect(tries.length / begun.length).toBeLessThan(12);
    });
});
