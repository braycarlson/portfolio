import { assert } from '@/assert';
import { clamp, mix } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import { count_seconds, find_picture, find_span, type Role, type Span } from './actors';
import { find_link } from './links';
import {
    count_run,
    find_passed,
    find_since,
    name_stop,
    plan_runs,
    type Run,
} from './runs';
import { find_film, SHEETS, type Film, type SheetName } from './sheets';

const BEATS_MOST = 32;

export interface Beat {
    readonly film: string;
    readonly part?: string;
    readonly rate?: number;
    readonly seconds?: number;
    readonly to?: Pair;
}

type Change = readonly [string, string];

export interface Script {
    readonly beats: readonly Beat[];
    readonly changes: readonly Change[];
    readonly places: readonly Pair[];
    readonly runs: readonly (Run | null)[];
    readonly sheet: SheetName;
    readonly starts: readonly number[];
}

export function find_passage({ places, runs, starts }: Script, x: number): number {
    assert(places.length > runs.length, 'the script has too few places');
    assert(starts.length === places.length, 'the numbers of start times and places differ');
    assert(Number.isFinite(x), 'the x coordinate is not finite');

    const index = runs.findIndex((run, beat) => (
        run !== null && at(places, beat)[0] <= x && x <= at(places, beat + 1)[0]
    ));

    const run = at(runs, index);
    assert(run !== null, 'the run is null');

    const [from, to] = [at(places, index)[0], at(places, index + 1)[0]];
    const time = at(starts, index) + find_since(run, (x - from) / (to - from) * run.long);
    assert(time <= at(starts, index + 1), 'the time of the passage is after the end of the beat');

    return time;
}

export function perform(script: Script, clock: number): Role {
    assert(script.starts.length > script.beats.length, 'the script has too few start times');
    assert(clock >= 0, 'the step time is negative');

    const { beats, changes, places, runs, sheet, starts } = script;
    const later = starts.findIndex((start) => start > clock);
    const index = later < 0 ? beats.length - 1 : Math.min(later - 1, beats.length - 1);
    const { film: name, part, rate = 1 } = at(beats, index);
    const film = find_film(sheet, name);
    const since = clock - at(starts, index);
    const [x, z] = at(places, index);
    const link = find_link(sheet, at(changes, index), since);
    const run = at(runs, index);

    if (run !== null) {
        const [goal_x, goal_z] = at(places, index + 1);
        const passed = find_passed(run, since);
        const share = clamp(passed / run.long, 0, 1);
        const length = count_seconds(film, [0, film.seconds.length]);

        const clock = (run.phase + passed * run.stretch) / film.stride * length;

        return {
            ...link ?? { clock, film: name },
            place: [mix(x, goal_x, share), 0, mix(z, goal_z, share)],
            sheet,
        };
    }

    return {
        ...link ?? { clock: since * rate, film: name, ...part ? { part } : {} },
        place: [x + find_way(film, since * rate, find_span(film, part)), 0, z],
        sheet,
    };
}

export function write_script(sheet: SheetName, from: Pair, beats: readonly Beat[]): Script {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(from.every(Number.isFinite), 'the start position is not finite');
    assert(beats.length > 0, 'the list of beats is empty');
    assert(beats.length <= BEATS_MOST, 'the number of beats exceeds the maximum');
    assert(!at(beats, beats.length - 1).to, 'the script has no beat after the last run');

    const places: Pair[] = [from];

    for (const { film: name, part, rate = 1, seconds, to } of beats) {
        const place = at(places, places.length - 1);
        const film = find_film(sheet, name);
        const span = find_span(film, part);
        const lasts = seconds ?? count_seconds(film, span) / rate;
        const way = to ? 0 : find_way(film, lasts * rate, span);
        places.push(to ?? [place[0] + way, place[1]]);
    }

    const runs = find_runs(sheet, places, beats);
    const starts = [0];

    for (const [index, { film: name, part, rate = 1, seconds }] of beats.entries()) {
        const film = find_film(sheet, name);
        const run = at(runs, index);
        const length = count_seconds(film, find_span(film, part)) / rate;
        const lasts = run === null ? seconds ?? length : count_run(run);
        starts.push(at(starts, starts.length - 1) + lasts);
    }

    const changes = find_changes(sheet, beats, runs);

    return Object.freeze({ beats, changes, places, runs, sheet, starts });
}

function find_changes(
    sheet: SheetName,
    beats: readonly Beat[],
    runs: readonly (Run | null)[],
): Change[] {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(beats.length === runs.length, 'the numbers of beats and runs differ');

    const ends = beats.map(({ film }, index): Change => {
        const run = at(runs, index);

        if (run === null) return [film, film];

        const stops = run.phase + run.long * run.stretch;

        return [name_stop(sheet, film, run.phase), name_stop(sheet, film, stops)];
    });

    return ends.map(([to], index): Change => {
        if (index === 0) return [to, to];

        const goes_on = [index - 1, index].every((beat) => at(runs, beat) !== null);

        return [goes_on ? to : at(ends, index - 1)[1], to];
    });
}

function find_runs(
    sheet: SheetName,
    places: readonly Pair[],
    beats: readonly Beat[],
): (Run | null)[] {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(places.length === beats.length + 1, 'the number of places does not match the beats');
    assert(beats.length <= BEATS_MOST, 'the number of beats exceeds the maximum');

    const runs: (Run | null)[] = [];

    for (const [index, { to }] of beats.entries()) {
        if (runs.length > index) continue;

        if (!to) {
            runs.push(null);
            continue;
        }

        const rest = beats.slice(index);
        const legs = rest.slice(0, rest.findIndex((beat) => !beat.to)).map((beat, more) => {
            const [from, goal] = [at(places, index + more), at(places, index + more + 1)];
            const long = Math.hypot(goal[0] - from[0], goal[1] - from[1]);

            return { film: beat.film, long, rate: beat.rate ?? 1 };
        });

        runs.push(...plan_runs(sheet, legs, index > 0));
    }

    return runs;
}

function find_way(film: Film, clock: number, [from, to]: Span): number {
    assert(film.seconds.length > 0, 'the film has no frame durations');
    assert(clock >= 0, 'the film time is negative');
    assert(from < to, 'the frame range is empty');

    const { travel } = film;

    if (!travel) return 0;

    const total = count_seconds(film, [from, to]);
    const start = from > 0 ? at(travel, from - 1) : 0;
    const length = at(travel, to - 1) - start;
    const runs = Math.floor(clock / total);
    const left = clock - runs * total;
    const picture = find_picture(film, left, [from, to], true);
    const before = picture > from ? at(travel, picture - 1) : start;
    const passed = left - count_seconds(film, [from, picture]);
    const share = clamp(passed / at(film.seconds, picture), 0, 1);
    const way = runs * length + mix(before, at(travel, picture), share) - start;
    assert(way >= 0, 'the distance is negative');

    return way;
}
