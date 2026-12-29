import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

interface Song {
    readonly away: number;
    readonly cracked: boolean;
    readonly ends: number;
    readonly key: number;
    readonly loads: number;
    readonly plays: number;
    readonly pressed: number;
}

interface Night {
    readonly long: number;
    readonly songs: readonly Song[];
}

export interface Machine {
    readonly cracked: boolean;
    readonly down: number;
    readonly finder: number;
    readonly key: number;
    readonly lamp: number;
    readonly late: number;
    readonly lift: number;
    readonly needle: number;
    readonly playing: number;
    readonly tray: number;
}

export interface Press {
    readonly key: number;
    readonly near: number;
    readonly push: number;
}

const PRESS_SECONDS = 0.14;

export const NIGHTS: readonly Night[] = Object.freeze([
    {
        long: 16,
        songs: [{
            away: 14.6,
            cracked: false,
            ends: 13,
            key: 8,
            loads: 1.6,
            plays: 3.6,
            pressed: 1.3,
        }],
    },
    {
        long: 15.4,
        songs: [{
            away: 14.4,
            cracked: false,
            ends: 11.6,
            key: 8,
            loads: 0.9,
            plays: 6.9,
            pressed: 0.5,
        }],
    },
    {
        long: 18.6,
        songs: [
            {
                away: 6.6,
                cracked: true,
                ends: 4.9,
                key: 9,
                loads: 1.1,
                plays: 3.7,
                pressed: 0.8,
            },
            {
                away: 17.8,
                cracked: false,
                ends: 16.2,
                key: 8,
                loads: 7.2,
                plays: 9.4,
                pressed: 6.9,
            },
        ],
    },
]);

export function read_machine(step: number, clock: number): Machine {
    assert(step < NIGHTS.length, 'the step index is out of range');
    assert(clock >= 0, 'the clock is negative');

    const { long, songs } = at(NIGHTS, step);
    const time = clock % long;
    const begun = songs.filter((song) => song.pressed <= time).length;
    const song = at(songs, Math.max(0, begun - 1));
    const loaded = clamp((time - song.loads) / (song.plays - song.loads), 0, 1);
    const away = clamp((time - song.ends) / (song.away - song.ends), 0, 1);
    const down = smooth(0.93, 1, loaded) * (1 - smooth(0, 0.1, away));
    const plays = song.cracked ? 0 : down;

    return {
        cracked: song.cracked,
        down: plays,
        finder: smooth(0, 0.28, loaded) * (1 - smooth(0.86, 1, away)),
        key: song.key,
        lamp: song.cracked ? smooth(3.7, 3.9, time) * (1 - smooth(6.8, 7, time)) : 0,
        late: time - song.pressed,
        lift: smooth(0.5, 0.78, loaded) * (1 - smooth(0.3, 0.6, away)),
        needle: smooth(0.76, 0.93, loaded) * (1 - smooth(0.08, 0.3, away)),
        playing: plays,
        tray: smooth(0.28, 0.5, loaded) * (1 - smooth(0.6, 0.86, away)),
    };
}

export function read_press(step: number, clock: number): Press {
    assert(step < NIGHTS.length, 'the step index is out of range');
    assert(clock >= 0, 'the clock is negative');

    const { long, songs } = at(NIGHTS, step);
    const time = clock % long;
    const next = songs.findIndex((song) => time < song.pressed + 1.2);
    const { key, pressed } = at(songs, Math.max(0, next));
    const late = time - pressed - (next < 0 ? long : 0);
    const near = smooth(-0.9, -0.2, late) * (1 - smooth(0.25, 1.1, late));
    const push = smooth(-PRESS_SECONDS, 0, late) * (1 - smooth(0.12, 0.3, late));

    return { key, near, push };
}
