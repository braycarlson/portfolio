import { assert } from '@/assert';
import { Pace } from '../pace';
import { create_random } from '../random';
import type { Price } from '../gauge';

const HICCUP_REFRESHES = 3;

export const DETAILS = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.3]);
export const FAST = 1000 / 144;
export const FRAMES_MAX = 100_000;
export const PLAIN = 1000 / 60;
export const SCREENS = Object.freeze([60, 75, 120, 144, 240]);

export interface Computer {
    readonly fixed: number;
    readonly hiccups?: number;
    readonly queue?: number;
    readonly refresh: number;
    readonly shown?: number;
    readonly tick?: number;
    readonly whole: number;
}

export interface Frame {
    readonly detail: number;
    readonly now: number;
    readonly stall: number;
}

interface Player {
    readonly handheld?: boolean;
    readonly price?: Price;
    readonly top?: number;
}

export interface Stretch extends Computer {
    readonly changes?: boolean;
    readonly pause?: number;
    readonly seconds: number;
}

export function count_changes(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'the list of frames is empty');

    return frames.filter(({ detail }, index) => {
        const before = frames[index - 1];

        return before !== undefined && before.detail !== detail;
    }).length;
}

export function draw({ fixed, whole }: Computer, detail: number): number {
    assert(fixed <= 1, 'the fixed share of the drawing time is greater than 1');
    assert(whole > 0, 'the drawing time is not positive');
    assert(detail > 0, 'the detail level is not positive');

    return whole * (fixed + (1 - fixed) * detail * detail);
}

export function find_late(frames: readonly Frame[], refresh: number): number {
    assert(frames.length > 0, 'the list of frames is empty');
    assert(refresh > 0, 'the refresh interval is not positive');

    const late = frames.filter(({ stall }) => stall > 1.5 * refresh).length / frames.length;
    assert(late <= 1, 'the share of late frames is greater than 1');

    return late;
}

export function find_mean(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'the list of frames is empty');

    return frames.reduce((sum, { stall }) => sum + stall, 0) / frames.length;
}

export function find_middle(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'the list of frames is empty');

    const details = frames.map(({ detail }) => detail).sort((left, right) => left - right);
    const middle = details[details.length >> 1];
    assert(middle !== undefined, 'the median detail is undefined');

    return middle;
}

export function find_price({ fixed, whole }: Computer): Price {
    assert(fixed <= 1, 'the fixed share of the drawing time is greater than 1');
    assert(whole > 0, 'the drawing time is not positive');

    return { fixed: whole * fixed, whole: whole * (1 - fixed) };
}

export function find_sharp(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'the list of frames is empty');

    return frames.filter(({ detail }) => detail === 1).length / frames.length;
}

export function never_time(): number {
    throw new Error('The time was read during playback.');
}

export function play(
    stretches: readonly Stretch[],
    { handheld = false, price, top = 1 }: Player = {},
): readonly Frame[] {
    assert(stretches.length > 0, 'the list of stretches is empty');
    assert(typeof handheld === 'boolean', 'the handheld flag is not a boolean');
    assert(top > 0, 'the maximum detail level is not positive');
    assert(price?.fixed !== Infinity, 'the fixed time is not finite');

    const random = create_random(stretches.length);
    const frames: Frame[] = [];
    let [current] = stretches;
    let blocked = 0;
    let done = 0;
    let now = 0;
    let read = 0;
    let until = 0;

    const pace = new Pace(top, handheld, () => {
        assert(current !== undefined, 'the current stretch is undefined');

        const spent = draw(current, pace.detail);
        blocked += spent;

        return spent;
    });

    if (price) pace.expect(price);

    for (const stretch of stretches) {
        const { changes = false, hiccups = 0, pause = 0, queue = 1, refresh } = stretch;
        const { seconds, shown = 1, tick } = stretch;
        current = stretch;
        until += seconds * 1000;

        if (changes) pace.change();
        if (pause > 0) pace.note(pause);

        for (let guard = 0; guard < FRAMES_MAX; guard += 1) {
            if (now >= until) break;

            const { detail } = pace;
            const extra = random() < hiccups ? HICCUP_REFRESHES * refresh : 0;
            done = Math.max(done, now) + draw(stretch, detail) + extra + blocked;
            blocked = 0;
            const waits = Math.ceil((done - now) / refresh - queue - 1e-6);
            const stall = Math.max(shown, waits) * refresh;
            now += stall;
            const clock = tick === undefined ? now : tick * Math.floor(now / tick);
            pace.note(clock - read);
            read = clock;
            frames.push({ detail, now, stall });
        }
    }

    return frames;
}

export function since(frames: readonly Frame[], seconds: number): readonly Frame[] {
    assert(frames.length > 0, 'the list of frames is empty');
    assert(seconds >= 0, 'the number of seconds is negative');

    return frames.filter(({ now }) => now > seconds * 1000);
}
