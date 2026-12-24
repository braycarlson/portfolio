import { assert } from '@/utils/assert';
import { NOTES } from './tuning';

export interface Entry {
    readonly loose: number;
    readonly loudness: number | null;
    readonly most: number;
    readonly room: number;
    readonly slows: boolean;
    readonly total: number;
}

const CATALOG = Object.freeze({
    air: {
        loose: 0,
        loudness: -34,
        most: 1,
        room: 0.1,
        slows: true,
        total: 1,
    },
    bowl: {
        loose: 0,
        loudness: -21,
        most: 3,
        room: 0.5,
        slows: false,
        total: 1,
    },
    chime: {
        loose: 0.004,
        loudness: -27,
        most: 4,
        room: 0.5,
        slows: false,
        total: 2,
    },
    close: {
        loose: 0.06,
        loudness: -26,
        most: 3,
        room: 0.35,
        slows: true,
        total: 3,
    },
    crack: {
        loose: 0.05,
        loudness: -32,
        most: 3,
        room: 0.4,
        slows: true,
        total: 4,
    },
    deck: {
        loose: 0.04,
        loudness: -25,
        most: 5,
        room: 0.3,
        slows: true,
        total: 3,
    },
    drop: {
        loose: 0.12,
        loudness: -37,
        most: 12,
        room: 0.6,
        slows: true,
        total: 8,
    },
    grind: {
        loose: 0,
        loudness: -29,
        most: 1,
        room: 0.2,
        slows: true,
        total: 1,
    },
    jam: {
        loose: 0,
        loudness: -19,
        most: 1,
        room: 0.4,
        slows: false,
        total: 1,
    },
    knock: {
        loose: 0,
        loudness: -23,
        most: 2,
        room: 0.4,
        slows: true,
        total: 1,
    },
    lap: {
        loose: 0.08,
        loudness: -37,
        most: 9,
        room: 0.4,
        slows: true,
        total: 4,
    },
    note: {
        loose: 0.0015,
        loudness: -25,
        most: 18,
        room: 0.42,
        slows: false,
        total: NOTES.length,
    },
    plunge: {
        loose: 0.05,
        loudness: -25,
        most: 4,
        room: 0.35,
        slows: true,
        total: 3,
    },
    rise: {
        loose: 0.06,
        loudness: -28,
        most: 2,
        room: 0.35,
        slows: true,
        total: 2,
    },
    room: {
        loose: 0,
        loudness: null,
        most: 1,
        room: 0,
        slows: false,
        total: 2,
    },
    shard: {
        loose: 0.08,
        loudness: -37,
        most: 6,
        room: 0.5,
        slows: true,
        total: 6,
    },
    shatter: {
        loose: 0,
        loudness: -20,
        most: 1,
        room: 0.5,
        slows: false,
        total: 1,
    },
    snap: {
        loose: 0,
        loudness: -23,
        most: 1,
        room: 0.4,
        slows: true,
        total: 1,
    },
    still: {
        loose: 0,
        loudness: -44,
        most: 1,
        room: 0.1,
        slows: false,
        total: 1,
    },
    stream: {
        loose: 0,
        loudness: -31,
        most: 1,
        room: 0.2,
        slows: true,
        total: 1,
    },
    tap: {
        loose: 0.05,
        loudness: -37,
        most: 3,
        room: 0.2,
        slows: false,
        total: 2,
    },
    thud: {
        loose: 0.05,
        loudness: -25,
        most: 4,
        room: 0.3,
        slows: true,
        total: 3,
    },
    tock: {
        loose: 0.05,
        loudness: -34,
        most: 6,
        room: 0.35,
        slows: true,
        total: 4,
    },
    tone: {
        loose: 0,
        loudness: -36,
        most: 1,
        room: 0.2,
        slows: false,
        total: 1,
    },
    touch: {
        loose: 0,
        loudness: -25,
        most: 1,
        room: 0.35,
        slows: true,
        total: 2,
    },
} as const satisfies Readonly<Record<string, Entry>>);

export type SoundName = keyof typeof CATALOG;

export interface SoundId {
    readonly index: number;
    readonly name: SoundName;
}

export const SOUND_NAMES = Object.freeze(Object.keys(CATALOG) as SoundName[]);

export const SOUNDS: readonly SoundId[] = Object.freeze(SOUND_NAMES.flatMap((name) => {
    return Array.from({ length: CATALOG[name].total }, (_, index) => ({ index, name }));
}));

export function describe_sound(name: SoundName): Entry {
    assert(name in CATALOG, 'there is no such sound');

    return CATALOG[name];
}
