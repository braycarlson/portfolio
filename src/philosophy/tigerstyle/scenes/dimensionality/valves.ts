import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { is_pressed, ROWS, VALVES } from './sound';

export const LEARNS = Object.freeze([2.4, 5.2, 8.0] as const);
export const LISTENERS_FROM = LEARNS[2] + 4;
export const NOTE_SECONDS = 0.42;

const LOOP_FROM = 14;
const PRESS_SECONDS = 0.07;

const TUNE = Object.freeze([
    4, 4, 0, 4, 4, 0, 0,
    6, 6, 2, 4, 0, 2, 6,
    7, 5, 3, 1, 1, 6, 4, 2, 0, 0, 5, 7, 7, 3, 2, 6, 4, 0, 1, 5, 3, 7,
] as const);

export const LOOP_AT = LEARNS[0] + LOOP_FROM * NOTE_SECONDS;
export const LOOP_LONG = (TUNE.length - LOOP_FROM) * NOTE_SECONDS;

export interface Valves {
    readonly down: readonly number[];
    readonly known: readonly number[];
    readonly late: number;
    readonly row: number;
}

const OPEN: Valves = Object.freeze({
    down: Object.freeze([0, 0, 0] as const),
    known: Object.freeze([0, 0, 0] as const),
    late: 9,
    row: 0,
});

function read_note(index: number): number {
    assert(index < 100000, 'the note index is out of range');

    if (index < 0) return 0;

    const slot = index < TUNE.length
        ? index
        : LOOP_FROM + (index - LOOP_FROM) % (TUNE.length - LOOP_FROM);
    const row = at(TUNE, slot);
    assert(row < ROWS, 'the row index is out of range');

    return row;
}

export function read_valves(step: number, clock: number): Valves {
    assert(step >= 0, 'the step index is negative');
    assert(clock >= 0, 'the clock is negative');

    if (step === 2) return OPEN;

    const time = step === 0 ? clock : clock + LISTENERS_FROM;
    const played = (time - LEARNS[0]) / NOTE_SECONDS;
    const index = Math.floor(played);
    const late = (played - index) * NOTE_SECONDS;
    const [row, after] = [read_note(index), read_note(index + 1)];
    const moved = smooth(NOTE_SECONDS - PRESS_SECONDS, NOTE_SECONDS, late);

    return {
        down: Array.from({ length: VALVES }, (_, valve) => {
            const from = is_pressed(row, valve) ? 1 : 0;
            const to = is_pressed(after, valve) ? 1 : 0;

            return from + (to - from) * moved;
        }),
        known: LEARNS.map((from) => time > from - PRESS_SECONDS ? 1 : 0),
        late: index < 0 ? 9 : late,
        row,
    };
}
