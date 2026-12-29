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
    assert(frames.length > 0, 'there are no frames');

    return frames.filter(({ detail }, index) => {
        const before = frames[index - 1];

        return before !== undefined && before.detail !== detail;
    }).length;
}

export function draw({ fixed, whole }: Computer, detail: number): number {
    assert(fixed <= 1, 'the fixed part is a share of the whole');
    assert(whole > 0, 'drawing takes time');
    assert(detail > 0, 'there is nothing to draw');

    return whole * (fixed + (1 - fixed) * detail * detail);
}

export function find_late(frames: readonly Frame[], refresh: number): number {
    assert(frames.length > 0, 'there are no frames');
    assert(refresh > 0, 'the screen shows nothing');

    const late = frames.filter(({ stall }) => stall > 1.5 * refresh).length / frames.length;
    assert(late <= 1, 'more frames are late than there are');

    return late;
}

export function find_mean(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    return frames.reduce((sum, { stall }) => sum + stall, 0) / frames.length;
}

export function find_middle(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    const details = frames.map(({ detail }) => detail).sort((left, right) => left - right);
    const middle = details[details.length >> 1];
    assert(middle !== undefined, 'there is no frame in the middle');

    return middle;
}

export function find_price({ fixed, whole }: Computer): Price {
    assert(fixed <= 1, 'the fixed part is a share of the whole');
    assert(whole > 0, 'drawing takes time');

    return { fixed: whole * fixed, whole: whole * (1 - fixed) };
}

export function find_sharp(frames: readonly Frame[]): number {
    assert(frames.length > 0, 'there are no frames');

    return frames.filter(({ detail }) => detail === 1).length / frames.length;
}

export function never_time(): number {
    throw new Error('Nobody times a slow phone while it plays.');
}

export function play(
    stretches: readonly Stretch[],
    { handheld = false, price, top = 1 }: Player = {},
): readonly Frame[] {
    assert(stretches.length > 0, 'there is nothing to play');
    assert(typeof handheld === 'boolean', 'the device is held in a hand or it is not');
    assert(top > 0, 'the picture has no detail');
    assert(price?.fixed !== Infinity, 'the picture is never done');

    const random = create_random(stretches.length);
    const frames: Frame[] = [];
    let [current] = stretches;
    let blocked = 0;
    let done = 0;
    let now = 0;
    let read = 0;
    let until = 0;

    const pace = new Pace(top, handheld, () => {
        assert(current !== undefined, 'nothing is drawn yet');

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
    assert(frames.length > 0, 'there are no frames');
    assert(seconds >= 0, 'time starts at zero');

    return frames.filter(({ now }) => now > seconds * 1000);
}
