import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { survey } from '../engine/path';
import { paint_notes } from '../scenes/control-plane/lanes';
import { PLAYERS, SONGS } from '../scenes/control-plane/parts';
import { read_score, type Flight } from '../scenes/control-plane/score';
import { list_frames } from './chance';
import type { Ink, InkStroke } from '../engine/ink';
import score from '../scenes/control-plane/score.json';
import type { Notes } from './heard';

const LATE_LEAST = 0.07;
const LATE_MOST = 0.18;
const LONG = 56;
const NOTES: Notes = score;
const ROAD = survey([[0, 0, 0], [-LONG / 2, 0, 0], [-LONG, 0, 0]], 150);

type Swell = (share: number) => number;

interface Head {
    readonly far: number;
    readonly high: number;
}

interface Onset {
    readonly late: number;
    readonly pitch: number;
}

function list_heads(flight: Flight, player: number): readonly Head[] {
    assert(flight.pace > 0, 'a sound flies forwards');
    assert(player < PLAYERS, 'there are four players');

    const heads: Head[] = [];
    const ink = {
        lay(stroke: InkStroke, path: (share: number) => Vector, swell?: Swell): void {
            assert(stroke.width > 0, 'a stroke is seen');
            assert(typeof path === 'function', 'a stroke goes somewhere');

            if (!swell) return;

            const [x, y] = path(0.5);
            heads.push({ far: -x, high: y });
        },
    } as unknown as Ink;

    paint_notes(ink, ROAD, flight, player);

    return heads;
}

function list_onsets(step: number, player: number, clock: number): readonly Onset[] {
    assert(step < SONGS.length, 'the scene has no such step');
    assert(player < PLAYERS, 'there are four players');
    assert(clock >= 0, 'time ran backwards');

    const { clips, every, from } = at(SONGS, step);

    return Array.from({ length: Math.ceil(clock / every) + 1 }, (_, round) => (
        (NOTES[at(clips, round % clips.length)]?.[`sax${player}`] ?? []).map(
            ([start = 0, pitch = 0]): Onset => ({
                late: clock - from - round * every - Number(start),
                pitch: Number(pitch),
            }),
        )
    )).flat();
}

describe.each([0, 1, 2])('the notes that are painted on step %d', (step) => {
    test('come out of the horn one after the other just behind their sound', () => {
        const behind: number[] = [];

        for (const clock of list_frames(at(SONGS, step).every * 2 + 6, 0.21)) {
            const { flights } = read_score(step, clock);

            for (const [player, flight] of flights.entries()) {
                const is_loose = step > 0 && flight.from > 0;

                if (is_loose) continue;

                const heads = list_heads(flight, player);
                const onsets = list_onsets(step, player, clock);
                const heard = heads.map(({ far }) => onsets.filter(({ late }) => (
                    late > far / flight.pace + LATE_LEAST && late < far / flight.pace + LATE_MOST
                )));

                for (const found of heard) expect(found).toHaveLength(1);

                for (const [index, { far, high }] of heads.entries()) {
                    const [first, own] = [heard[0]?.[0], heard[index]?.[0]];
                    assert(first !== undefined, 'the first painted note is heard');
                    assert(own !== undefined, 'a painted note is heard');

                    behind.push(own.late - far / flight.pace);
                    const above = high - at(heads, 0).high;

                    expect(Math.sign(Math.round(above * 1e6))).toBe(
                        Math.sign(own.pitch - first.pitch),
                    );
                }
            }
        }

        expect(behind.length).toBeGreaterThan(40);
        expect(Math.max(...behind) - Math.min(...behind)).toBeLessThan(0.02);
    });
});
