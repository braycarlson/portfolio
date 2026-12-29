import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Pace } from '../pace';
import { create_random } from '../random';

import {
    DETAILS,
    draw,
    find_late,
    find_mean,
    find_middle,
    find_price,
    find_sharp,
    FRAMES_MAX,
    never_time,
    PLAIN,
    play,
    since,
    type Computer,
} from './player';

const DETAILS_SOFT = Object.freeze([0.25, 0.21]);
const FULL = 0.9;
const PHONE_REFRESH = 8.25;

describe('Pace.expect on a phone', () => {
    const prices = [0.5, 6, 12, 16, 20, 27, 40, 60, 90, 140].flatMap((whole) => (
        [0.02, 0.15, 0.4].map((fixed) => ({ fixed, refresh: PLAIN, whole }))
    ));

    test.each(prices)('selects the highest detail that fits ($whole ms, $fixed)', (computer) => {
        const pace = new Pace(1, true, never_time);
        pace.expect(find_price(computer));
        const best = DETAILS.find((detail) => draw(computer, detail) <= FULL * PLAIN);

        if (best === undefined) {
            const least = draw(computer, 0.3);
            expect(draw(computer, pace.detail)).toBeLessThanOrEqual(1.25 * least);
        } else {
            expect(pace.detail).toBe(best);
        }
    });

    test.each([20, 33, 60, 90])('no picture is late on a phone that needs %d ms', (whole) => {
        const slow = { fixed: 0.05, refresh: PLAIN, whole };
        const phone = { handheld: true, price: find_price(slow) };
        const frames = play([{ ...slow, seconds: 1.9 }], phone);
        expect(find_late(frames, PLAIN)).toBe(0);
    });

    test.each([90, 120, 144])('a slow phone at %d Hz draws 60 frames/s from the start', (rate) => {
        const slow = { fixed: 0.05, refresh: 1000 / rate, whole: 40 };
        const phone = { handheld: true, price: find_price(slow) };
        const frames = play([{ ...slow, seconds: 60 }], phone);
        expect(find_late(frames, PLAIN)).toBeLessThan(0.02);
        expect(find_mean(frames)).toBeLessThan(1.05 * PLAIN);
        expect(find_middle(frames)).toBeGreaterThanOrEqual(0.44);
    });

    test.each([
        [60, 1],
        [90, 1],
        [96, 1],
        [100, 1],
        [120, 2],
        [144, 2],
        [165, 2],
    ])('a phone with %d Hz and %d refreshes per picture draws about 60 frames/s', (rate, shown) => {
        for (const whole of [30, 40, 50, 60]) {
            const slow = { fixed: 0.05, refresh: 1000 / rate, shown, whole };
            const phone = { handheld: true, price: find_price(slow) };
            const later = since(play([{ ...slow, seconds: 60 }], phone), 4);
            expect(find_mean(later)).toBeLessThan(1.12 * PLAIN);
        }
    });

    test('the detail adapts if the expected price is too high or too low', () => {
        const quick = { fixed: 0.1, refresh: PLAIN, seconds: 40, whole: 6 };
        const shy = play([quick], { handheld: true, price: { fixed: 0, whole: 90 } });
        expect(find_sharp(since(shy, 20))).toBe(1);

        const slow = { fixed: 0.1, refresh: PLAIN, seconds: 20, whole: 60 };
        const bold = play([slow], { handheld: true, price: { fixed: 0, whole: 1 } });
        expect(find_mean(since(bold, 4))).toBeLessThan(1.05 * PLAIN);
    });
});

describe('Pace.change on a phone', () => {
    const heavy = { fixed: 0, refresh: PLAIN, whole: 40 };

    function count_changes(pace: Pace, seconds: number, computer: Computer): number {
        assert(pace.detail > 0, 'the detail level is not positive');
        assert(seconds > 0, 'the number of seconds is not positive');
        assert(computer.refresh > 0, 'the refresh interval is not positive');

        const { refresh } = computer;
        let changes = 0;
        let spent = 0;

        for (let guard = 0; guard < FRAMES_MAX; guard += 1) {
            if (spent >= 1000 * seconds) break;

            const { detail } = pace;
            const stall = refresh * Math.ceil(draw(computer, detail) / refresh - 1e-6);
            pace.note(stall);
            changes += pace.detail === detail ? 0 : 1;
            spent += stall;
        }

        assert(changes < FRAMES_MAX, 'the number of changes is not less than FRAMES_MAX');

        return changes;
    }

    function hold_up(pace: Pace, frames: number): number {
        assert(pace.detail > 0, 'the detail level is not positive');
        assert(frames < FRAMES_MAX, 'the number of frames is not less than FRAMES_MAX');

        let changes = 0;

        for (let frame = 0; frame < frames; frame += 1) {
            const { detail } = pace;
            pace.note(frame % 3 === 2 ? 2 * PLAIN : PLAIN);
            changes += pace.detail === detail ? 0 : 1;
        }

        assert(changes < frames, 'the number of changes is not less than the number of frames');

        return changes;
    }

    test.each(DETAILS)('starts at most one level below a detail of %d', (detail) => {
        const pace = new Pace(1, true, never_time);
        const whole = 0.99 * FULL * PLAIN / detail ** 2;
        pace.expect({ fixed: 0, whole });
        expect(pace.detail).toBe(detail);

        pace.change();
        pace.rest();
        const place = DETAILS.indexOf(detail);
        const lower = DETAILS[Math.min(DETAILS.length - 1, place + 1)];
        expect(pace.detail).toBe(place === 0 ? 1 : Number(lower));

        count_changes(pace, 4, { ...heavy, whole });
        expect(pace.detail).toBe(detail);
    });

    test.each([
        [600, 'change'],
        [1500, 'change'],
        [3000, 'forget'],
    ] as const)('adapts to a heavy scene after %d uneven frames (%s)', (frames, tell) => {
        const pace = new Pace(1, true, never_time);
        pace.expect(find_price({ ...heavy, whole: 20 }));
        expect(hold_up(pace, frames)).toBeGreaterThan(0);

        pace[tell]();
        count_changes(pace, 3, { ...heavy, whole: 120 });
        expect(draw({ ...heavy, whole: 120 }, pace.detail)).toBeLessThan(PLAIN);
    });

    test('tries a higher detail less often after failed attempts', () => {
        const pace = new Pace(1, true, never_time);
        pace.expect(find_price(heavy));
        const first = count_changes(pace, 60, heavy);
        pace.change();
        const second = count_changes(pace, 60, heavy);

        expect(first).toBeGreaterThan(second);
        expect(second).toBeGreaterThan(0);
    });

    test.each([4, 12, 30, 90])('adapts after %d seconds with a fixed drawing time', (seconds) => {
        const pace = new Pace(1, true, never_time);
        const light = { fixed: 0, refresh: PLAIN, whole: 20 };
        pace.expect(find_price(light));
        count_changes(pace, 2, light);
        count_changes(pace, seconds, { ...light, fixed: 1 });
        pace.change();
        count_changes(pace, 3, { ...light, whole: 120 });

        expect(draw({ ...light, whole: 120 }, pace.detail)).toBeLessThan(PLAIN);
    });

    test('does not try a lower detail again under the same frame rate cap', () => {
        const pace = new Pace(1, true, never_time);
        const saver = { fixed: 1, refresh: 2 * PLAIN, whole: PLAIN };
        pace.expect({ fixed: 0, whole: PLAIN });
        const first = count_changes(pace, 20, saver);
        const { detail } = pace;
        pace.change();
        const second = count_changes(pace, 20, saver);

        expect(first).toBeGreaterThan(1);
        expect(second).toBe(0);
        expect(pace.detail).toBe(detail);
    });
});

describe('a phone with a high refresh rate', () => {
    const price = { fixed: 4.8, whole: 52 };

    test.each([
        [[54, 39, 7]],
        [[49, 42, 8, 1]],
        [[74, 18, 8]],
    ])('does not reduce the detail for uneven but short frame times (%j)', (shares) => {
        const pace = new Pace(1, true, never_time);
        pace.expect(price);
        const { detail } = pace;
        const random = create_random(shares.length);
        const seen: number[] = [];

        for (let count = 0; count < 3000; count += 1) {
            const lot = 100 * random();
            const refreshes = shares.findIndex((_, index) => (
                lot < shares.slice(0, index + 1).reduce((sum, share) => sum + share, 0)
            ));

            pace.note((refreshes < 0 ? 1 : refreshes + 1) * PHONE_REFRESH);
            seen.push(pace.detail);
        }

        expect(Math.min(...seen)).toBe(detail);
    });

    test.each([0, 3, 6, 9])('reaches full detail with a clock jitter of %d ms', (wobble) => {
        const pace = new Pace(1, true, never_time);
        pace.expect(price);
        const { detail } = pace;
        const random = create_random(5);
        const seen: number[] = [];
        let before = 0;

        for (let count = 0; count < 3000; count += 1) {
            const after = wobble * random() ** 3;
            pace.note(PLAIN + after - before);
            seen.push(pace.detail);
            before = after;
        }

        expect(Math.min(...seen)).toBe(detail);
        expect(seen.at(-1)).toBe(1);
    });

    test.each([50, 66, 99, 300])('reaches full detail with one %d ms frame per second', (stall) => {
        const pace = new Pace(1, true, never_time);
        pace.expect(price);
        const { detail } = pace;
        const seen: number[] = [];

        for (let count = 0; count < 3000; count += 1) {
            pace.note(count % 60 === 59 ? stall : 2 * PHONE_REFRESH);
            seen.push(pace.detail);
        }

        expect(Math.min(...seen)).toBe(detail);
        expect(seen.at(-1)).toBe(1);
    });

    test.each([
        [[50, 60, 70], 5],
        [[50, 54, 58, 62, 66, 70], 5],
        [[50, 70], 1.5],
        [[44, 56, 68], 1.5],
    ])('reduces the detail when the load increases (%j, %d s)', (loads, seconds) => {
        for (const hiccups of [0.06, 0.07, 0.08, 0.09]) {
            const phone = { fixed: 0.1, hiccups, refresh: PHONE_REFRESH };
            const climb = loads.map((whole) => ({ ...phone, seconds, whole }));
            const last = { ...phone, seconds: 40, whole: Math.max(...loads) };
            const first = find_price({ ...phone, whole: Math.min(...loads) });
            const frames = play([...climb, last], { handheld: true, price: first });
            const later = since(frames, loads.length * seconds + 6);

            expect(find_middle(later)).toBe(0.3);
            expect(find_mean(later)).toBeLessThan(PLAIN);
        }
    });
});

describe('an attempt at a higher detail', () => {
    const screen = { refresh: PHONE_REFRESH, shown: 2 };

    test('is undone within 2 seconds if it fails and the drawing time was fixed before', () => {
        for (const whole of [60, 97, 125]) {
            const busy = { ...screen, fixed: 1, seconds: 20, whole: 1.25 * PLAIN };
            const calm = { ...screen, fixed: 0.01, seconds: 60, whole };
            const frames = play([busy, calm], { handheld: true, price: find_price(calm) });
            let slowest = 0;
            let spent = 0;

            for (const { detail, stall } of since(frames, 20)) {
                spent = draw(calm, detail) > 1.05 * PLAIN ? spent + stall : 0;
                slowest = Math.max(slowest, spent);
            }

            expect(slowest).toBeGreaterThan(0);
            expect(slowest).toBeLessThan(2000);
        }
    });

    test('is undone in fewer than 12 frames on average if it fails', () => {
        const slow = { fixed: 0.05, queue: 0, refresh: PLAIN, whole: 60 };
        const phone = { handheld: true, price: find_price(slow) };
        const frames = play([{ ...slow, seconds: 120 }], phone);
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

    test.each([
        [0.44, 52],
        [0.25, 160],
    ])('is undone within 333 ms if a third of the frames are late (%d)', (detail, whole) => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 4.8, whole });
        expect(pace.detail).toBe(detail);

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            if (pace.detail > detail) break;

            pace.note(2 * PHONE_REFRESH);
        }

        expect(pace.detail).toBeGreaterThan(detail);
        let spent = 0;

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            if (pace.detail === detail) break;

            const stall = (frame % 3 === 2 ? 3 : 2) * PHONE_REFRESH;
            pace.note(stall);
            spent += stall;
        }

        expect(spent).toBeGreaterThan(0);
        expect(spent).toBeLessThan(333);
    });
});

describe('a lower detail that did not help', () => {
    const LATE = 0.15;

    function give_up(pace: Pace): number {
        assert(pace.detail > Math.min(...DETAILS), 'the detail is already at the lowest level');

        const { detail } = pace;

        wait(pace, LATE, (now) => now < detail);
        let softest = detail;

        wait(pace, LATE, (now) => {
            softest = now === detail ? softest : now;

            return now === detail;
        });

        assert(softest < detail, 'no lower detail was tried');

        return softest;
    }

    function wait(pace: Pace, late: number, is_done: (detail: number) => boolean): number {
        assert(pace.detail > 0, 'the detail level is not positive');
        assert(late > 0, 'the share of late frames is not positive');
        assert(late <= 1, 'the share of late frames is greater than 1');

        let spent = 0;

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            if (is_done(pace.detail)) break;

            const is_late = Math.floor((frame + 1) * late) > Math.floor(frame * late);
            const stall = is_late ? 2 * PLAIN : PLAIN;
            pace.note(stall);
            spent += stall;
        }

        assert(is_done(pace.detail), 'the expected detail was not reached in FRAMES_MAX frames');
        assert(spent >= 0, 'the elapsed time is negative');

        return spent;
    }

    test.each([
        [0.9, 0, 1000],
        [0.4, 2000, 3000],
    ])('is selected again if %d of the frames are late (%d to %d ms)', (late, least, most) => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 0, whole: 20 });
        const softest = give_up(pace);
        const spent = wait(pace, late, (detail) => detail === softest);

        expect(spent).toBeGreaterThan(least);
        expect(spent).toBeLessThan(most);
        expect(wait(pace, 0.9, (detail) => detail < softest)).toBeLessThan(1000);
    });

    test.each([
        [LATE, 4000],
        [0.25, 4000],
    ])('with %d of the frames late, it is not tried again for at least %d ms', (late, least) => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 0, whole: 20 });
        const { detail } = pace;
        give_up(pace);
        const spent = wait(pace, late, (now) => now !== detail);

        expect(spent).toBeGreaterThan(least);
        expect(spent).toBeLessThan(3 * least);
    });

    test('is not tried again for 4 seconds if few frames are late in the first 2 seconds', () => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 0, whole: 20 });
        const { detail } = pace;
        give_up(pace);
        let spent = 0;

        for (let frame = 0; frame < 130; frame += 1) {
            const stall = frame % 6 === 5 ? 2 * PLAIN : PLAIN;
            pace.note(stall);
            spent += stall;
        }

        expect(spent).toBeLessThan(3000);
        expect(pace.detail).toBe(detail);
        expect(spent + wait(pace, 0.9, (now) => now !== detail)).toBeGreaterThan(4000);
    });
});

describe('the detail levels below 0.3', () => {
    const plain = Math.min(...DETAILS);

    const slow = DETAILS_SOFT.flatMap((detail) => (
        [60, 90, 120].map((rate) => {
            const whole = FULL * PLAIN / (0.05 + 0.95 * detail ** 2);

            return [detail, rate, { fixed: 0.05, refresh: 1000 / rate, whole }] as const;
        })
    ));

    test.each(slow)('are used on a phone that is too slow (%d, %d Hz)', (detail, _, phone) => {
        expect(draw(phone, plain)).toBeGreaterThan(1.1 * PLAIN);

        for (const guess of [phone, { ...phone, whole: phone.whole / 2 }]) {
            const price = find_price(guess);
            const later = since(play([{ ...phone, seconds: 60 }], { handheld: true, price }), 5);
            expect(find_middle(later)).toBe(detail);
            expect(find_mean(later)).toBeLessThan(1.05 * PLAIN);
        }
    });

    test.each(slow)('are not used on a computer (%d, %d Hz)', (_, __, computer) => {
        const frames = play([{ ...computer, seconds: 60 }]);

        expect(Math.min(...frames.map(({ detail }) => detail))).toBe(plain);
    });

    test.each([0, 0.03, 0.06])('are not used if level 0.3 is fast enough (%d late)', (hiccups) => {
        const phone = { fixed: 0.05, hiccups, refresh: PHONE_REFRESH, whole: 110 };
        const price = find_price(phone);
        const frames = play([{ ...phone, seconds: 120 }], { handheld: true, price });

        expect(draw(phone, plain)).toBeGreaterThan(0.85 * PLAIN);
        expect(Math.min(...frames.map(({ detail }) => detail))).toBe(plain);
    });

    test.each([
        [1.1, plain],
        [1.2, 0.25],
        [1.5, 0.21],
    ])('expect selects them only if level 0.3 is much too slow (%d frames)', (frames, detail) => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 0, whole: frames * PLAIN / plain ** 2 });

        expect(pace.detail).toBe(detail);
    });

    test('are rarely used if they do not reduce the drawing time', () => {
        const busy = { fixed: 1, refresh: PHONE_REFRESH, whole: 1.5 * PLAIN };
        const price = { fixed: 0, whole: 100 };
        const later = since(play([{ ...busy, seconds: 240 }], { handheld: true, price }), 120);

        expect(find_middle(later)).toBeGreaterThanOrEqual(plain);
        expect(later.filter(({ detail }) => detail < plain).length).toBeLessThan(later.length / 10);
    });

    test.each(DETAILS_SOFT)('are not reduced further by a change of scene (%d)', (detail) => {
        const pace = new Pace(1, true, never_time);
        pace.expect({ fixed: 0, whole: 0.99 * FULL * PLAIN / detail ** 2 });
        expect(pace.detail).toBe(detail);

        pace.change();
        expect(pace.detail).toBe(detail);
    });
});

describe('a phone that is always too slow', () => {
    test.each([1, 1.5, 2, 3])('the detail is above 0.2 at %d frames per picture', (share) => {
        for (let stall = 2 * PLAIN; stall < 150; stall += 0.7) {
            const pace = new Pace(1, true, never_time);
            pace.expect({ fixed: 0, whole: 2000 });

            for (let frame = 0; frame < 400; frame += 1) pace.note(share * stall);

            expect(pace.detail).toBeGreaterThan(0.2);
        }
    });
});

describe('Pace.skip', () => {
    const price = { fixed: 0, whole: 0.99 * FULL * PLAIN };

    test.each([false, true])('ignores the 3 frames after a skip (handheld: %p)', (handheld) => {
        const pace = new Pace(1, handheld, () => price.whole);
        pace.expect(price);

        for (let frame = 0; frame < 600; frame += 1) {
            const loads = frame % 10 === 0;

            if (loads) pace.skip();
            else pace.note(frame % 10 < 4 ? 40 : PLAIN);

            expect(pace.detail).toBe(1);
        }
    });

    test.each([false, true])('does not ignore other late frames (handheld: %p)', (handheld) => {
        const pace = new Pace(1, handheld, () => 2 * PLAIN * pace.detail ** 2);
        pace.expect(price);
        let spent = 0;

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            if (pace.detail < 1) break;

            if (frame % 10 === 0) pace.skip();
            else pace.note(2 * PLAIN);

            spent += 2 * PLAIN;
        }

        expect(spent).toBeGreaterThan(0);
        expect(spent).toBeLessThan(1500);
    });
});

describe('Pace.resize', () => {
    test('a computer adapts to a larger picture within 2 seconds', () => {
        let whole = 12;
        const pace = new Pace(1, false, () => whole * pace.detail ** 2);
        pace.resize(1e6);

        for (let frame = 0; frame < 3000; frame += 1) {
            pace.note(frame % 3 === 2 ? 2 * PLAIN : PLAIN);
        }

        whole = 120;
        pace.resize(1e7);
        let spent = 0;

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            const cost = whole * pace.detail ** 2;

            if (cost <= PLAIN) break;

            const stall = PLAIN * Math.ceil(cost / PLAIN);
            pace.note(stall);
            spent += stall;
        }

        expect(whole * pace.detail ** 2).toBeLessThanOrEqual(PLAIN);
        expect(spent).toBeLessThan(2000);
    });

    test('a computer reaches full detail for a smaller picture within 1 second', () => {
        let whole = 60;
        const pace = new Pace(1, false, () => whole * pace.detail ** 2);
        pace.resize(1e7);

        for (let frame = 0; frame < 600; frame += 1) {
            pace.note(PLAIN * Math.ceil(whole * pace.detail ** 2 / PLAIN));
        }

        expect(pace.detail).toBeLessThan(1);

        whole = 6;
        pace.resize(1e6);

        for (let now = 0; now < 1000; now += PLAIN) pace.note(PLAIN);

        expect(pace.detail).toBe(1);
    });

    test('has no effect on a phone', () => {
        const random = create_random(7);
        const paces = [new Pace(1, true, never_time), new Pace(1, true, never_time)] as const;
        const [resized, plain] = paces;

        for (let frame = 0; frame < 20_000; frame += 1) {
            const stall = PLAIN * (random() < 0.2 ? 2 : 1);

            if (frame % 50 === 0) resized.resize(1 + Math.floor(1e6 * random()));

            for (const pace of paces) pace.note(stall);

            expect(resized.detail).toBe(plain.detail);
        }

        expect(plain.detail).toBeLessThan(1);
    });
});
