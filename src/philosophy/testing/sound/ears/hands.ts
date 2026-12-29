import { assert } from '@/assert';
import { find_film, SHEETS } from '../../engine/sheets';
import { pan_to, type Seen } from '../seen';
import { strike, type Strike, type StrikeName } from '../strikes';

const ARMS: readonly string[] = Object.freeze(['point', 'startle', 'think', 'wave']);
const COMES = 1;
const HOLD = 'hold';
const LIFTS: readonly string[] = Object.freeze(['raise']);
const LOWERS = 0.6;
const RESTS = 0;
const SITS = 4;
const STANDS = 12;
const THERE = 2;

type Stages = ReadonlyMap<number, number>;

interface Gesture {
    readonly begins: StrikeName;
    readonly ends: StrikeName | null;
    readonly softer: number;
    readonly stages: Stages;
}

const GESTURES: readonly Gesture[] = Object.freeze([
    { begins: 'lantern-down', ends: 'lantern-up', softer: 1, stages: find_stands() },
    { begins: 'lantern-raise', ends: 'lantern-raise', softer: LOWERS, stages: find_holds(LIFTS) },
    { begins: 'notebook-open', ends: 'notebook-shut', softer: 1, stages: find_reads() },
    { begins: 'sit', ends: null, softer: 1, stages: find_sits() },
    { begins: 'sleeve', ends: 'sleeve', softer: LOWERS, stages: find_holds(ARMS) },
]);

export function hear_hands(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(GESTURES.length > 0, 'the list of gestures is empty');

    const [now, old] = [after.acted.get('angela'), before.acted.get('angela')];

    if (!now) return [];
    if (!old) return [];

    const pan = pan_to(after, now.place[0]);

    return GESTURES.flatMap(({ begins, ends, softer, stages }): Strike[] => {
        const [stage, was] = [stages.get(now.frame) ?? RESTS, stages.get(old.frame) ?? RESTS];

        if (stage === was) return [];
        if (was === RESTS) return [strike(begins, pan)];
        if (was === COMES) return [];
        return ends === null ? [] : [strike(ends, pan, softer)];
    });
}

function find_holds(names: readonly string[]): Stages {
    assert(names.length > 0, 'the list of film names is empty');
    assert(COMES < THERE, 'the first stage is not less than the second stage');

    return new Map(names.flatMap((name) => {
        const { frames, parts = {} } = find_film('angela', name);
        const [from = 0, to = 0] = parts[HOLD] ?? [];
        assert(from < to, `the held part of the film ${name} is empty`);

        return frames.map((frame, picture) => (
            [frame, picture >= from && picture < to ? THERE : COMES] as const
        ));
    }));
}

function find_reads(): Stages {
    const { frames, parts = {} } = find_film('angela', 'write');
    const [from = 0, to = 0] = parts[HOLD] ?? [];
    assert(from > 0, 'the start of the held part is not positive');
    assert(from < to, 'the held part of the film is empty');

    return new Map(frames.slice(from - 1, to).map((frame, index) => (
        [frame, index === 0 ? COMES : THERE] as const
    )));
}

function find_sits(): Stages {
    const { frames } = find_film('angela', 'sit');
    assert(frames.length > SITS, 'the index of the first sitting picture is out of range');
    assert(SITS > 0, 'the index of the first sitting picture is not positive');

    return new Map(frames.slice(SITS).map((frame) => [frame, THERE] as const));
}

function find_stands(): Stages {
    const films = Object.values(SHEETS.angela.films);

    const stands = new Set(films.flatMap(({ frames, lamp = [] }) => (
        frames.filter((_, picture) => (lamp[picture]?.[1] ?? Infinity) <= STANDS)
    )));

    assert(stands.size > 0, 'there are no frames with a standing lantern');
    assert(stands.size < SHEETS.angela.frames.length, 'all frames have a standing lantern');

    return new Map([...stands].map((frame) => [frame, THERE] as const));
}
