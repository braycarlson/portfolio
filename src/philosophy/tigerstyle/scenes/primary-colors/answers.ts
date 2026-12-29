import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { type Vector } from '@/philosophy/engine/vector';

export const ANSWER_LONG = 12.4;
export const BAND_TALL = 30;
export const TAP_AT = 1.1;
export const ANSWERED_FROM = TAP_AT + 0.12;

const BAND_DEEP = -9.5;
const BAND_FROM = 2.9;
const ENDS_AT = 11.2;
const REACH_SECONDS = 0.85;

export interface Answer {
    readonly after: number;
    readonly spots: readonly number[];
    readonly wide: number;
}

export const ANSWERS: readonly Answer[] = Object.freeze([
    Object.freeze({ after: 0.95, spots: [-28.0, -25.8, -23.6], wide: 2.2 }),
    Object.freeze({ after: 2.9, spots: [-13.6], wide: 2.0 }),
    Object.freeze({ after: 5.9, spots: [9.6], wide: 0.5 }),
    Object.freeze({ after: 0.12, spots: [18.1, 20.4, 22.7, 25.0, 27.3, 29.6], wide: 2.3 }),
]);

export const BANDS = ANSWERS.reduce((sum, { spots }) => sum + spots.length, 0);

const LEAVE_SECONDS = 0.6;
const READY_SECONDS = 0.6;
const REPLY_NONE: Reply = Object.freeze({ gone: 1, heard: 0, reach: 0, ready: 0, written: 0 });

export const REPLIES_NONE: readonly Reply[] = Object.freeze(ANSWERS.map(() => REPLY_NONE));

export interface Reply {
    readonly gone: number;
    readonly heard: number;
    readonly reach: number;
    readonly ready: number;
    readonly written: number;
}

export function read_leaving({ gone, heard, reach, written }: Reply, spent: number): Reply {
    assert(gone <= 1, 'the fade of the answer is greater than 1');
    assert(heard >= 0, 'the sound level of the answer is negative');
    assert(reach >= 0, 'the reach of the answer is negative');
    assert(written >= 0, 'the written share of the answer is negative');
    assert(spent >= 0, 'the elapsed time is negative');

    return {
        gone: Math.min(1, gone + spent / LEAVE_SECONDS),
        heard: Math.max(0, heard - spent / LEAVE_SECONDS),
        reach,
        ready: 0,
        written: Math.max(0, written - spent / LEAVE_SECONDS),
    };
}

export function read_reply({ after }: Answer, clock: number): Reply {
    assert(after > 0, 'the delay of the answer is not positive');
    assert(clock >= 0, 'the clock is negative');

    const time = clock % ANSWER_LONG;
    const late = time - TAP_AT - after;
    const gone = smooth(ENDS_AT, ENDS_AT + 0.8, time);

    return {
        gone,
        heard: smooth(-0.05, 0.12, late) * (1 - gone),
        reach: smooth(0, REACH_SECONDS, late),
        ready: late > -READY_SECONDS && gone < 0.5 ? 1 : 0,
        written: smooth(-0.1, 0.75, late) * (1 - gone),
    };
}

export function read_tap(clock: number): number {
    assert(clock >= 0, 'the clock is negative');

    const time = clock % ANSWER_LONG;
    const drops = smooth(TAP_AT - 0.12, TAP_AT, time);
    const raised = smooth(TAP_AT - 0.55, TAP_AT - 0.2, time) * (1 - drops);
    const back = smooth(TAP_AT + 0.12, TAP_AT + 0.5, time);
    const rested = 1 - smooth(ANSWER_LONG - 0.7, ANSWER_LONG, time);
    const lifted = raised * 0.55 + back * rested * 0.16;
    assert(lifted >= 0, 'the pen height is negative');

    return lifted;
}

export function read_band(spot: number, share: number, time: number): Vector {
    assert(Number.isFinite(spot), 'the position of the band is not finite');
    assert(share >= 0, 'the share is negative');
    assert(Number.isFinite(time), 'the time is not finite');

    const sway = Math.sin(share * 4 - time * 1.1 + spot * 0.05) * 0.45 * share;
    const lean = Math.sin(spot * 7.3) * 0.35 * share;
    const low = BAND_FROM + 0.9 * (1 + Math.sin(spot * 12.7));

    return [spot + sway + lean, low + share * BAND_TALL, BAND_DEEP - 0.1 * Math.sin(spot * 3.1)];
}
