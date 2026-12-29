import { assert } from '@/assert';

export type FlowName =
    | 'bridge'
    | 'fire'
    | 'grind'
    | 'purr'
    | 'rain'
    | 'rewind'
    | 'shimmer'
    | 'skitter'
    | 'slide'
    | 'swarm'
    | 'toy'
    | 'wind'
    | 'wings';

export type StrikeName =
    | 'bells'
    | 'bump'
    | 'call'
    | 'catch'
    | 'clink'
    | 'flag'
    | 'flap'
    | 'flicker'
    | 'gust'
    | 'jam'
    | 'jump'
    | 'land'
    | 'lantern-down'
    | 'lantern-raise'
    | 'lantern-up'
    | 'leap'
    | 'light'
    | 'notebook-open'
    | 'notebook-shut'
    | 'opening'
    | 'out'
    | 'paper'
    | 'paw'
    | 'paw-snow'
    | 'paw-wood'
    | 'red'
    | 'ring'
    | 'shutter'
    | 'sit'
    | 'sleeve'
    | 'smash'
    | 'smoke'
    | 'step'
    | 'step-wood'
    | 'stone'
    | 'thud'
    | 'thunder'
    | 'tick'
    | 'touchdown'
    | 'trail'
    | 'window'
    | 'write';

export interface Flow {
    readonly level: number;
    readonly name: FlowName;
    readonly pan: number;
}

export interface Strike {
    readonly level: number;
    readonly name: StrikeName;
    readonly note: number | null;
    readonly pan: number;
}

export function strike(
    name: StrikeName,
    pan: number,
    level = 1,
    note: number | null = null,
): Strike {
    assert(name.length > 0, 'the sound name is empty');
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
    assert(level > 0, 'the level is not positive');
    assert(level <= 1, 'the level is greater than 1');
    assert(note === null || note >= 0, 'the note index is negative');

    return { level, name, note, pan };
}
