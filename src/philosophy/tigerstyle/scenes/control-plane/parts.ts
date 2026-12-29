import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { join_takes, type Line, type Note, type Part } from '../../band/score';
import score from './score.json';

export const PLAYERS = 4;

const EARLY = 0.05;

export interface Song {
    readonly clips: readonly string[];
    readonly every: number;
    readonly from: number;
}

export const SONGS: readonly Song[] = Object.freeze([
    {
        clips: Array.from({ length: 16 }, (_, index) => `cue-${index + 1}`),
        every: 0.92,
        from: 1.0,
    },
    { clips: ['page-1', 'page-2'], every: 10, from: 1.08 },
    { clips: ['race-1', 'race-2'], every: 12.5, from: 5.88 },
]);

const LINES: readonly (readonly Line[])[] = Object.freeze(SONGS.map(({ clips, every }) => (
    Array.from({ length: PLAYERS }, (_, player) => (
        join_takes(score, { clips, every, voice: `sax${player}` })
    ))
)));

export function read_part(step: number, clock: number, player: number): Part {
    assert(step < SONGS.length, 'the step index is out of range');
    assert(clock >= 0, 'the clock is negative');
    assert(player < PLAYERS, 'the player index is out of range');

    return { line: at(at(LINES, step), player), time: clock - at(SONGS, step).from };
}

export function read_take(step: number, round: number, player: number): readonly Note[] {
    assert(step < SONGS.length, 'the step index is out of range');
    assert(round >= 0, 'the round number is negative');
    assert(player < PLAYERS, 'the player index is out of range');

    const { clips, every } = at(SONGS, step);
    const { items } = at(at(LINES, step), player);
    const start = round % clips.length * every;

    return items
        .map((note) => ({ ...note, from: note.from - start }))
        .filter(({ from }) => from >= -EARLY && from < every - EARLY);
}
