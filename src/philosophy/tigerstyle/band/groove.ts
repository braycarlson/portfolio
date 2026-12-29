import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

const PRESS_SECONDS = 0.07;
const RAISE_SECONDS = 0.2;
const ROCK_FADE = 1.5;
const ROCK_PACE = 12;

export const BEAT = 0.5;
export const PLACES = Object.freeze([
    'click',
    'crash',
    'floor',
    'ride',
    'snare',
    'tom',
] as const);

export type Place = typeof PLACES[number];

export interface Hit {
    readonly beat: number;
    readonly hard: number;
    readonly place: Place;
}

export interface Tune {
    readonly beats: number;
    readonly hats: readonly number[];
    readonly kick: readonly number[];
    readonly left: readonly Hit[];
    readonly nods: number;
    readonly rests: number;
    readonly right: readonly Hit[];
}

export interface Reach {
    readonly from: Hit;
    readonly gap: number;
    readonly share: number;
    readonly to: Hit;
}

function place(name: Place, hard: number, beats: readonly number[]): readonly Hit[] {
    assert(name.length > 0, 'the drum name is empty');
    assert(hard > 0, 'the force of the hits is not positive');
    assert(beats.length > 0, 'the list of beats is empty');

    return beats.map((beat) => ({ beat, hard, place: name }));
}

function sort(...hits: readonly (readonly Hit[])[]): readonly Hit[] {
    assert(hits.length > 0, 'the list of hits is empty');

    return Object.freeze(hits.flat().sort((one, other) => one.beat - other.beat));
}

const COUNT: Tune = Object.freeze({
    beats: 8,
    hats: [],
    kick: [],
    left: place('click', 0.2, [0, 1, 2, 3]),
    nods: 8,
    rests: 0,
    right: place('click', 0.8, [0, 1, 2, 3]),
});

const FETCH: Tune = Object.freeze({
    beats: 8,
    hats: [1, 3, 5, 7],
    kick: [0, 2.67, 4, 6.67],
    left: sort(place('crash', 1, [0]), place('snare', 0.5, [1.67, 3, 4.67, 6, 7])),
    nods: 8,
    rests: 6.8,
    right: place('ride', 0.6, [0.02, 1, 1.67, 2, 3, 3.67, 4, 5, 5.67, 6, 7, 7.67]),
});

const PLAY: Tune = Object.freeze({
    beats: 16,
    hats: [1, 3, 5, 7, 9, 11, 13],
    kick: [0, 2.67, 4, 6.67, 8, 9.67, 12, 13, 14, 15],
    left: sort(
        place('crash', 1, [0, 8]),
        place('snare', 0.6, [1.67, 3, 4.67, 6.33, 7, 9.67, 11, 12.33, 13, 13.67]),
        place('tom', 0.8, [14.33, 15]),
    ),
    nods: 16,
    rests: 0,
    right: sort(
        place('ride', 0.6, [1, 1.67, 2, 3, 3.67, 4, 5, 5.67, 6, 7, 7.67]),
        place('ride', 0.6, [9, 9.67, 10, 11, 11.67, 12]),
        place('snare', 0.9, [13.33, 14]),
        place('floor', 1, [14.67, 15.33]),
    ),
});

const ANSWER: Tune = Object.freeze({
    beats: 24.8,
    hats: [],
    kick: [0, 4, 8, 12, 16],
    left: sort(place('crash', 0.8, [0]), place('tom', 0.7, [0.34, 0.67])),
    nods: 20,
    rests: 0,
    right: sort(
        place('floor', 0.8, [1]),
        place('ride', 0.6, [2, 3, 3.67, 4, 5, 5.67, 6, 7, 7.67, 8, 9, 9.67, 10]),
        place('ride', 0.6, [11, 11.67, 12, 13, 13.67, 14, 15, 15.67, 16, 17, 17.67, 18]),
        place('ride', 0.6, [19, 19.67]),
    ),
});

export const TUNES: readonly Tune[] = Object.freeze([COUNT, FETCH, PLAY, ANSWER]);

export function read_late(beats: readonly number[], beat: number, long: number): number {
    assert(beats.every(Number.isFinite), 'a beat is not finite');
    assert(beat >= 0, 'the beat is negative');
    assert(long > 0, 'the duration is not positive');

    if (beats.length === 0) return long;

    const late = beats.map((hit) => (beat - hit + long) % long);

    return Math.min(...late);
}

export function read_open({ beats, hats, rests }: Tune, beat: number): number {
    assert(beats > 0, 'the number of beats is not positive');
    assert(hats.every((hit) => hit < beats), 'the beat of a hi-hat hit is out of range');
    assert(rests >= 0, 'the number of rest beats is negative');
    assert(beat >= 0, 'the beat is negative');

    const round = beats + rests;
    const parted = smooth(0.12, 0.42, read_late(hats, beat, round) * BEAT);
    const shut = smooth(-PRESS_SECONDS, 0, -read_soon(hats, beat, round) * BEAT);
    const open = parted * (1 - shut);
    assert(open <= 1, 'the open share of the hi-hat is greater than 1');

    return open;
}

export function read_press(beats: readonly number[], beat: number, long: number): number {
    assert(beats.every((hit) => hit < long), 'the beat of a hit is out of range');
    assert(beat >= 0, 'the beat is negative');
    assert(long > 0, 'the duration is not positive');

    const soon = -read_soon(beats, beat, long) * BEAT;
    const down = smooth(-PRESS_SECONDS, 0, soon);
    const held = Math.exp(-5 * read_late(beats, beat, long) * BEAT);
    const raised = smooth(-RAISE_SECONDS, -PRESS_SECONDS, soon) * (1 - down);
    const press = Math.max(held, down) - 0.4 * raised;
    assert(press <= 1, 'the press of the pedal is greater than 1');

    return press;
}

export function read_reach(hits: readonly Hit[], beat: number, long: number): Reach {
    assert(hits.length > 0, 'the list of hits is empty');
    assert(beat >= 0, 'the beat is negative');
    assert(beat < long, 'the beat is out of range');

    const passed = hits.filter((hit) => hit.beat <= beat).length;
    const from = at(hits, (passed + hits.length - 1) % hits.length);
    const to = at(hits, passed % hits.length);
    const gap = (to.beat - from.beat + long) % long || long;
    const late = (beat - from.beat + long) % long;

    return { from, gap, share: late / gap, to };
}

export function read_rock(beats: readonly number[], beat: number, long: number): number {
    assert(beats.every((hit) => hit < long), 'the beat of a hit is out of range');
    assert(beat >= 0, 'the beat is negative');
    assert(long > 0, 'the duration is not positive');

    let rock = 0;

    for (const hit of beats) {
        const late = (beat - hit + long) % long * BEAT;
        rock += Math.exp(-ROCK_FADE * late) * Math.sin(ROCK_PACE * late);
    }

    assert(Math.abs(rock) <= beats.length, 'the swing of the cymbal exceeds the number of hits');

    return rock;
}

export function read_soon(beats: readonly number[], beat: number, long: number): number {
    assert(beats.every(Number.isFinite), 'a beat is not finite');
    assert(beat >= 0, 'the beat is negative');
    assert(long > 0, 'the duration is not positive');

    if (beats.length === 0) return long;

    return Math.min(...beats.map((hit) => (hit - beat % long + long) % long));
}

export function read_struck(tune: Tune, name: Place): readonly number[] {
    assert(tune.beats > 0, 'the number of beats is not positive');
    assert(name.length > 0, 'the drum name is empty');

    return [...tune.left, ...tune.right]
        .filter((hit) => hit.place === name)
        .map((hit) => hit.beat);
}
