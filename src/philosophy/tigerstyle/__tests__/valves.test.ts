import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import {
    FAN_LONG,
    is_pressed,
    read_row,
    read_strand,
    ROWS,
    VALVES,
    type Sound,
} from '../scenes/dimensionality/sound';
import { NOTE_SECONDS, read_valves } from '../scenes/dimensionality/valves';
import { find_jump, list_frames } from './chance';

const BELL: Vector = Object.freeze([2, 14, 1] as const);
const LINES = Object.freeze(Array.from({ length: ROWS }, (_, row) => row));

function hear(known: number, time = 0): Sound {
    assert(known <= VALVES, 'the number of known valves is greater than 3');
    assert(time >= 0, 'the time is negative');

    return {
        bell: BELL,
        drop: 0,
        known: Array.from({ length: VALVES }, (_, valve) => valve < known ? 1 : 0),
        slope: 0,
        tangle: 0,
        time,
    };
}

describe.each([0, 1, 2, 3])('the answers with %d known valves', (known) => {
    test('the number of answers doubles with each valve', () => {
        const heights = LINES.map((row) => read_row(hear(known), row, FAN_LONG).toFixed(6));

        expect(new Set(heights).size).toBe(2 ** known);
    });

    test('the strands of the answers do not cross each other', () => {
        for (let far = 0; far <= FAN_LONG; far += 0.2) {
            for (const time of [0, 0.7, 1.9, 3.3]) {
                const heights = LINES.map((row) => read_strand(hear(known, time), row, far)[1]);
                const sorted = [...heights].sort((one, other) => other - one);

                expect(heights).toEqual(sorted);
            }
        }
    });
});

test('the 8 answers of 3 valves have different patterns and equal gaps', () => {
    const patterns = LINES.map((row) => (
        Array.from({ length: VALVES }, (_, valve) => is_pressed(row, valve) ? 'down' : 'up').join()
    ));
    const heights = LINES.map((row) => read_row(hear(3), row, FAN_LONG));
    const gaps = heights.slice(1).map((high, index) => at(heights, index) - high);

    expect(new Set(patterns).size).toBe(ROWS);
    expect(Math.min(...gaps)).toBeGreaterThan(1);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9);
});

describe('read_valves', () => {
    test('the valves match the current answer from the start of the note', () => {
        for (const clock of list_frames(30)) {
            const { down, late, row } = read_valves(0, clock);

            if (late > NOTE_SECONDS - 0.08) continue;

            expect(down).toEqual(down.map((_, valve) => is_pressed(row, valve) ? 1 : 0));
        }
    });

    test('plays all 8 answers on the second step', () => {
        const rows = list_frames(20).map((clock) => read_valves(1, clock).row);

        expect(new Set(rows).size).toBe(ROWS);
    });

    test('presses only known valves', () => {
        for (const clock of list_frames(8)) {
            const { down, known } = read_valves(0, clock);

            for (const [valve, pressed] of down.entries()) {
                if (pressed > 0) expect(at(known, valve)).toBe(1);
            }
        }
    });

    test('moves the valves without jumps', () => {
        expect(find_jump(30, (clock) => read_valves(0, clock).down)).toBeLessThan(0.4);
    });
});
