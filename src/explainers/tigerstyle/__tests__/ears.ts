import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { read_level, type Cue, type Moment } from '../sound/cue';
import { read_loud, type Played, type Seen } from './club';
import type { ClipEntry } from '../sound/clips';

const BLOCK = 0.0101;
const EDGE = 0.3;
const FULL = 0.1;
const LATE_MOST = 0.1;
const NEAR = 0.5;
const SAMPLE = 7;
const SCRAP = 0.25;

export type Table = Readonly<Record<string, ClipEntry>>;

export interface Due {
    readonly cue: Cue;
    readonly name: string;
    readonly over: number;
    readonly when: number;
}

export interface Match {
    readonly due: Due;
    readonly late: number;
    readonly sound: Played;
}

export interface Report {
    readonly due: readonly Due[];
    readonly matches: readonly Match[];
    readonly strays: readonly string[];
}

export interface Listening {
    readonly cues: readonly Cue[];
    readonly latency: number;
    readonly played: readonly Played[];
    readonly seen: readonly Seen[];
    readonly table: Table;
}

function find_place(cue: Cue, moment: Moment): readonly [string, number] {
    assert(cue.clips.length > 0, 'a cue plays at least one clip');
    assert(moment.since >= 0, 'time ran backwards');

    const { clips, clock, every, from } = cue;
    const time = moment[clock] - from;
    const round = every > 0 ? Math.floor(time / every) : 0;

    return [at(clips, Math.max(0, round) % clips.length), round < 0 ? 0 : time - round * every];
}

function find_when(seen: readonly Seen[], cue: Cue, time: number): number {
    assert(seen.length > 1, 'the visit was too short');
    assert(cue.name.length > 0, 'a cue has a name');
    assert(Number.isFinite(time), 'a clock shows a time');

    const next = seen.findIndex(({ moment }) => moment[cue.clock] > time);

    if (next < 0) return Infinity;

    const after = at(seen, next);
    const gap = after.moment[cue.clock] - time;
    assert(gap >= 0, 'the frame comes after the cue');

    return after.at - gap;
}

function list_due(cue: Cue, { latency, seen, table }: Listening): readonly Due[] {
    assert(cue.clips.length > 0, 'a cue plays at least one clip');
    assert(latency >= 0, 'a sound is heard after it is played');
    assert(seen.length > 1, 'the visit was too short');
    assert(Object.keys(table).length > 0, 'there are no clips');

    if (cue.kind === 'bed') return [];

    const [first, last] = [at(seen, 0), at(seen, seen.length - 1)];
    const { clips, every, from, kind, rounds } = cue;
    const start = every > 0
        ? Math.max(0, Math.floor((first.moment[cue.clock] - from) / every))
        : 0;
    const count = every > 0 ? Math.ceil((last.moment[cue.clock] - from) / every) + 1 : 0;

    return Array.from({ length: count + 1 }, (_, index) => start + index)
        .filter((round) => round < rounds)
        .map((round) => {
            const name = at(clips, round % clips.length);
            const { lead, long } = table[name] ?? { lead: 0, long: 0 };
            const when = find_when(seen, cue, from + round * every);
            const whole = Math.min(cue.long, long - lead, every || Infinity);
            const lasts = kind === 'music' ? whole - latency - SCRAP : 0;

            return { cue, name, over: when + lasts, when };
        })
        .filter(({ when }) => when < last.at - EDGE)
        .filter(({ over }) => over >= first.at - (kind === 'music' ? SCRAP : LATE_MOST));
}

function match_sounds(due: readonly Due[], { latency, played, seen }: Listening): Match[] {
    assert(due.length > 0, 'something is heard on every step');
    assert(latency >= 0, 'a sound is heard after it is played');
    assert(played.length > 0, 'nothing was played');
    assert(seen.length > 1, 'the visit was too short');

    const first = at(seen, 0).at - BLOCK;
    const left = [...played];

    return due.flatMap((one) => {
        const near = left
            .map((sound) => ({ late: sound.begins + latency - one.when, sound }))
            .filter(({ sound }) => sound.name === one.name)
            .filter(({ sound }) => one.cue.kind === 'music' || sound.asked > first)
            .filter(({ late }) => Math.abs(late) < NEAR)
            .sort((first, second) => Math.abs(first.late) - Math.abs(second.late));
        const [best] = near;

        if (!best) return [];

        left.splice(left.indexOf(best.sound), 1);

        return [{ due: one, ...best }];
    });
}

export function compare(listening: Listening): Report {
    assert(listening.cues.length > 0, 'every step has some sound');
    assert(listening.seen.length > 1, 'the visit was too short');

    const { cues, played, seen } = listening;
    const [first, last] = [at(seen, 0).at, at(seen, seen.length - 1).at];
    const beds = cues.filter(({ kind }) => kind === 'bed').flatMap(({ clips }) => clips);
    const possible = cues.flatMap((cue) => list_due(cue, listening));
    const found = match_sounds(possible, listening);
    const strays = played
        .filter(({ asked }) => asked > first - BLOCK)
        .filter(({ name }) => !beds.includes(name))
        .filter(({ begins }) => begins < last - EDGE * 2)
        .filter(({ source }) => !found.some(({ sound }) => sound.source === source))
        .map(({ begins, name }) => `${name} at ${begins.toFixed(2)}`);

    return {
        due: possible.filter(({ over }) => over >= first - 1e-6),
        matches: found.filter(({ due }) => due.over >= first - 1e-6),
        strays,
    };
}

export function read_apart(listening: Listening, seconds: number): number {
    assert(listening.seen.length > 1, 'the visit was too short');
    assert(seconds > 0, 'listening takes time');

    const { cues, latency, played, seen } = listening;
    const ends = at(seen, seen.length - 1).at;
    const frames = seen.filter(({ at: now }) => now > ends - seconds)
        .filter((_, index) => index % SAMPLE === 0);
    const aparts = cues.filter(({ kind }) => kind === 'music').flatMap((cue) => (
        frames.flatMap(({ at: now, moment }) => {
            const [name, place] = find_place(cue, moment);
            const heard = now - latency;

            const rest = cue.every > 0 ? cue.every - place : Infinity;

            if (Math.min(place, rest) < FULL) return [];

            const sound = played
                .filter((other) => other.name === name)
                .filter(({ source }) => source.ends > heard)
                .findLast(({ source }) => source.begins <= heard);

            if (!sound) return [];

            const { clip, source } = sound;

            return [Math.abs(source.find_when(clip.from + clip.lead + place) - heard)];
        })
    ));

    return Math.max(0, ...aparts);
}

export function list_levels({ cues, played, seen }: Listening): readonly (readonly number[])[] {
    assert(cues.length > 0, 'every step has some sound');
    assert(played.length > 0, 'nothing was played');
    assert(seen.length > 1, 'the visit was too short');

    const { at: now, moment } = at(seen, seen.length - 1);

    return cues.filter(({ kind }) => kind !== 'effect').flatMap((cue) => {
        const sounding = played
            .filter(({ name }) => cue.clips.includes(name))
            .filter(({ source }) => source.begins < now - EDGE)
            .filter(({ source }) => source.ends > now + EDGE)
            .at(-1);

        if (!sounding) return [];

        return [[read_loud(sounding.way, now), read_level(cue, moment) * cue.dry]];
    });
}

export function read_worst(matches: readonly Match[], from: number): number {
    assert(matches.length > 0, 'nothing was heard');
    assert(from >= 0, 'the visit has a beginning');

    return Math.max(...matches
        .filter(({ due: { when } }) => when >= from)
        .map(({ late }) => Math.abs(late)));
}
