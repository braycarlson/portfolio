import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { PLAYERS, read_take, SONGS } from './parts';
import type { Note } from '../../band/score';

export const LEAVE_SECONDS = 0.7;
export const STAFFS = 4;
export const TICKS = Object.freeze([1.2, 2.05, 3.65, 4.5] as const);

const CHECKED = 5.1;
const HANDS = 2;
const LEAVE_PACE = 24;
const NOTE_LATE = 0.08;
const NOTE_LONG = 0.8;
const NOTE_PACE = 9;
const NOTE_SECONDS = 1.9;
const ORDER = Object.freeze([0, 3, 1, 2, 3, 0, 2, 1] as const);
const PAGE_ENDS = 7.2;
const PAGE_PACE = 16;
const SPRINT_ENDS = 9.6;
const SPRINT_PACE = 30;
const TAIL_PUSH = 16;

const CUES = at(SONGS, 0);
const PAGE = at(SONGS, 1);
const SPRINT = at(SONGS, 2);

const CHECKS = Object.freeze([
    Object.freeze({ along: 0, staff: 0, time: 0.7 } as const),
    Object.freeze({ along: 1, staff: 0, time: 1.2 } as const),
    Object.freeze({ along: 0, staff: 1, time: 1.55 } as const),
    Object.freeze({ along: 1, staff: 1, time: 2.05 } as const),
    Object.freeze({ along: 0, staff: 2, time: 2.4 } as const),
    Object.freeze({ along: 0.42, staff: 2, time: 2.75 } as const),
    Object.freeze({ along: 0.42, staff: 2, time: 3.3 } as const),
    Object.freeze({ along: 1, staff: 2, time: 3.65 } as const),
    Object.freeze({ along: 0, staff: 3, time: 4.0 } as const),
    Object.freeze({ along: 1, staff: 3, time: 4.5 } as const),
] as const);

export interface Flight {
    readonly from: number;
    readonly notes: readonly Note[];
    readonly pace: number;
    readonly to: number;
}

interface Call {
    readonly cue: number;
    readonly time: number;
}

export interface Strike {
    readonly player: number;
    readonly strength: number;
}

export interface Score {
    readonly along: number;
    readonly checking: number;
    readonly close: boolean;
    readonly fixed: number;
    readonly flights: readonly Flight[];
    readonly high: number;
    readonly nod: number;
    readonly plays: readonly number[];
    readonly rest: number;
    readonly sheet: number;
    readonly staff: number;
    readonly strikes: readonly Strike[];
    readonly struck: number;
    readonly ticks: readonly number[];
}

export const FLIGHT_NONE: Flight = Object.freeze({ from: 0, notes: [], pace: 1, to: 0 });
const STRIKE_NONE: Strike = Object.freeze({ player: 0, strength: 0 });

const SCORE_STILL: Score = Object.freeze({
    along: 0,
    checking: 0,
    close: false,
    fixed: 0,
    flights: Object.freeze(Array.from({ length: PLAYERS }, () => FLIGHT_NONE)),
    high: 0,
    nod: 0,
    plays: Object.freeze([0, 0, 0, 0]),
    rest: 0,
    sheet: 0,
    staff: 0,
    strikes: Object.freeze(Array.from({ length: HANDS }, () => STRIKE_NONE)),
    struck: 0,
    ticks: Object.freeze([0, 0, 0, 0]),
});

export function read_leaving(flight: Flight, late: number): Flight {
    assert(flight.to >= flight.from, 'the flight ends before its start');
    assert(late >= 0, 'the elapsed time is negative');

    const ahead = flight.to + late * LEAVE_PACE;
    const long = (flight.to - flight.from) * (1 - smooth(0, LEAVE_SECONDS, late));

    return { ...flight, from: ahead - long, to: ahead };
}

export function read_score(step: number, clock: number): Score {
    assert(step >= 0, 'the step index is negative');
    assert(clock >= 0, 'the clock is negative');

    if (step === 0) return read_cues(clock);

    if (step === 1) return read_page(clock);

    return read_sprint(clock);
}

function read_check(time: number): Pick<Score, 'along' | 'staff'> {
    assert(time >= 0, 'the time is negative');

    const next = CHECKS.findIndex((check) => time < check.time);

    if (next === 0) return at(CHECKS, 0);

    if (next < 0) return at(CHECKS, time < CHECKED ? CHECKS.length - 1 : 0);

    const [from, to] = [at(CHECKS, next - 1), at(CHECKS, next)];
    const share = smooth(from.time, to.time, time);

    return {
        along: from.along + (to.along - from.along) * share,
        staff: from.staff + (to.staff - from.staff) * share,
    };
}

function read_cues(clock: number): Score {
    assert(clock >= 0, 'the clock is negative');

    const slot = Math.floor((clock - CUES.from) / CUES.every);
    const lates = Array.from({ length: PLAYERS }, (_, player) => read_late(clock, slot, player));
    const late = clock - CUES.from - slot * CUES.every;

    return {
        ...SCORE_STILL,
        flights: lates.map(({ cue, time }, player) => read_note(time, cue, player)),
        nod: (slot < -1 ? 0 : read_drop(late - CUES.every)) + (slot < 0 ? 0 : read_drop(late)),
        plays: lates.map(({ time }) => smooth(0, 0.14, time) * (1 - smooth(0.6, 0.95, time))),
        strikes: Array.from({ length: HANDS }, (_, hand) => read_strike(clock, slot, hand)),
    };
}

function read_late(clock: number, slot: number, player: number): Call {
    assert(clock >= 0, 'the clock is negative');
    assert(Number.isInteger(slot), 'the cue slot is not an integer');
    assert(player < PLAYERS, 'the player index is out of range');

    let call: Call = { cue: 0, time: NOTE_SECONDS };

    for (let cue = Math.max(0, slot - ORDER.length + 1); cue <= slot; cue += 1) {
        if (at(ORDER, cue % ORDER.length) !== player) continue;

        call = { cue, time: clock - CUES.from - cue * CUES.every };
    }

    assert(call.time >= 0, 'the time since the call is negative');

    return call;
}

function read_note(time: number, cue: number, player: number): Flight {
    assert(time >= 0, 'the time since the call is negative');
    assert(cue >= 0, 'the cue index is negative');
    assert(player < PLAYERS, 'the player index is out of range');

    if (time >= NOTE_SECONDS) return FLIGHT_NONE;

    const to = Math.max(0, time - NOTE_LATE) * NOTE_PACE;
    const long = NOTE_LONG * NOTE_PACE * (1 - smooth(NOTE_SECONDS * 0.62, NOTE_SECONDS, time));
    const from = Math.max(0, to - long);
    assert(to >= from, 'the flight ends before its start');

    return { from, notes: read_take(0, cue, player), pace: NOTE_PACE, to };
}

function read_flights(step: number, clock: number, pace: number, ends: number): readonly Flight[] {
    assert(step < SONGS.length, 'the step index is out of range');
    assert(clock >= 0, 'the clock is negative');
    assert(pace > 0, 'the pace of the flight is not positive');
    assert(ends > 0, 'the end time of the song is not positive');

    const { every, from } = at(SONGS, step);
    const time = clock % every;
    const push = Math.max(0, time - ends) ** 2 * TAIL_PUSH;

    return Array.from({ length: PLAYERS }, (_, player): Flight => ({
        from: Math.max(0, time - ends) * pace + push,
        notes: read_take(step, Math.floor(clock / every), player),
        pace,
        to: Math.max(0, time - from - NOTE_LATE) * pace + push,
    }));
}

function read_page(clock: number): Score {
    assert(clock >= 0, 'the clock is negative');

    const time = clock % PAGE.every;
    const rest = smooth(1.7, 2.8, time) * (1 - smooth(9.0, 9.9, time));

    return {
        ...SCORE_STILL,
        flights: read_flights(1, clock, PAGE_PACE, PAGE_ENDS),
        high: smooth(0.15, 0.95, time) * (1 - smooth(4, 5, time)),
        nod: read_drop(time - PAGE.from),
        plays: SCORE_STILL.plays.map(() => smooth(1.0, 1.2, time) * (1 - smooth(7.1, 7.6, time))),
        rest,
        sheet: 1 - smooth(1.5, 2.6, time) + smooth(9.0, 9.9, time),
        struck: smooth(1.0, 1.14, time) * (1 - smooth(4, 5, time)),
    };
}

function read_drop(late: number): number {
    assert(Number.isFinite(late), 'the delay is not finite');

    return smooth(-0.12, 0, late) * (1 - smooth(0.12, 0.6, late));
}

function read_sprint(clock: number): Score {
    assert(clock >= 0, 'the clock is negative');

    const time = clock % SPRINT.every;
    const playing = smooth(5.8, 6.0, time) * (1 - smooth(9.5, 9.9, time));

    return {
        ...SCORE_STILL,
        ...read_check(time),
        checking: 1 - smooth(4.7, CHECKED, time) + smooth(11.9, 12.4, time),
        close: time < 5.0 || time > 11.7,
        fixed: smooth(2.95, 3.2, time) * (1 - smooth(11.2, 11.3, time)),
        flights: read_flights(2, clock, SPRINT_PACE, SPRINT_ENDS),
        high: smooth(4.9, 5.6, time) * (1 - smooth(8, 9, time)),
        nod: read_drop(time - SPRINT.from),
        plays: SCORE_STILL.plays.map(() => playing),
        rest: smooth(6.5, 7.5, time) * (1 - smooth(11.2, 12.1, time)),
        sheet: 1 - smooth(6.2, 7.2, time) + smooth(11.3, 12.3, time),
        struck: smooth(5.8, 5.94, time) * (1 - smooth(8, 9, time)),
        ticks: TICKS.map((ticked) => (
            smooth(ticked, ticked + 0.22, time) * (1 - smooth(11.2, 11.3, time))
        )),
    };
}

function read_strike(clock: number, slot: number, hand: number): Strike {
    assert(clock >= 0, 'the clock is negative');
    assert(Number.isInteger(slot), 'the cue slot is not an integer');
    assert(hand < HANDS, 'the hand index is out of range');

    const next = slot + 1;
    const cue = Math.abs(next) % HANDS === hand ? next : slot;

    if (cue < 0) return STRIKE_NONE;

    const late = clock - CUES.from - cue * CUES.every;

    return {
        player: at(ORDER, cue % ORDER.length),
        strength: smooth(-0.24, 0, late) * (1 - smooth(0.24, 0.78, late)),
    };
}
