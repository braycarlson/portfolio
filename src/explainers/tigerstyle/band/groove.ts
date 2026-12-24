import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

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
    readonly right: readonly Hit[];
}

export interface Reach {
    readonly from: Hit;
    readonly gap: number;
    readonly share: number;
    readonly to: Hit;
}

function place(name: Place, hard: number, beats: readonly number[]): readonly Hit[] {
    assert(name.length > 0, 'a drum has a name');
    assert(hard > 0, 'a hit has some force');
    assert(beats.length > 0, 'there is nothing to hit');

    return beats.map((beat) => ({ beat, hard, place: name }));
}

function sort(...hits: readonly (readonly Hit[])[]): readonly Hit[] {
    assert(hits.length > 0, 'there is nothing to play');

    return Object.freeze(hits.flat().sort((one, other) => one.beat - other.beat));
}

const COUNT: Tune = Object.freeze({
    beats: 8,
    hats: [],
    kick: [],
    left: place('click', 0.2, [0, 1, 2, 3]),
    right: place('click', 0.8, [0, 1, 2, 3]),
});

const FETCH: Tune = Object.freeze({
    beats: 8,
    hats: [1, 3, 5, 7],
    kick: [0, 2.67, 4, 6.67],
    left: sort(place('crash', 1, [0]), place('snare', 0.5, [1.67, 3, 4.67, 6, 7])),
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
    right: sort(
        place('ride', 0.6, [1, 1.67, 2, 3, 3.67, 4, 5, 5.67, 6, 7, 7.67]),
        place('ride', 0.6, [9, 9.67, 10, 11, 11.67, 12]),
        place('snare', 0.9, [13.33, 14]),
        place('floor', 1, [14.67, 15.33]),
    ),
});

export const TUNES: readonly Tune[] = Object.freeze([COUNT, FETCH, PLAY]);

export function read_late(beats: readonly number[], beat: number, long: number): number {
    assert(beats.every(Number.isFinite), 'a hit has a beat');
    assert(beat >= 0, 'the music starts at zero');
    assert(long > 0, 'the music lasts');

    if (beats.length === 0) return long;

    const late = beats.map((hit) => (beat - hit + long) % long);

    return Math.min(...late);
}

export function read_reach(hits: readonly Hit[], beat: number, long: number): Reach {
    assert(hits.length > 0, 'the hand has nothing to hit');
    assert(beat >= 0, 'the music starts at zero');
    assert(beat < long, 'the music is over');

    const passed = hits.filter((hit) => hit.beat <= beat).length;
    const from = at(hits, (passed + hits.length - 1) % hits.length);
    const to = at(hits, passed % hits.length);
    const gap = (to.beat - from.beat + long) % long || long;
    const late = (beat - from.beat + long) % long;

    return { from, gap, share: late / gap, to };
}

export function read_struck(tune: Tune, name: Place): readonly number[] {
    assert(tune.beats > 0, 'the music lasts');
    assert(name.length > 0, 'a drum has a name');

    return [...tune.left, ...tune.right]
        .filter((hit) => hit.place === name)
        .map((hit) => hit.beat);
}
