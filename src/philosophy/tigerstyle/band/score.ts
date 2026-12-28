import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

export const NEVER = 1000;

const AIR_LEAST = 0.2;
const BREATH_LEAST = 0.25;
const BREATH_MOST = 0.6;
const NEAR = 0.12;
const NOTES_MOST = 128;
const SWELL_HELD = 0.45;
const SWELL_WIDE = 0.08;

export type Score = Readonly<Record<
    string,
    Readonly<Record<string, readonly (readonly number[])[]>>
>>;

export interface Timed {
    readonly from: number;
    readonly long: number;
}

export interface Note extends Timed {
    readonly finger: number;
    readonly force: number;
    readonly pitch: number;
}

export interface Line<Item extends Timed = Note> {
    readonly every: number;
    readonly items: readonly Item[];
    readonly phrases: readonly Timed[];
}

export interface Part<Item extends Timed = Note> {
    readonly line: Line<Item>;
    readonly time: number;
}

export interface Reading<Item extends Timed = Note> {
    readonly last: Item;
    readonly late: number;
    readonly next: Item;
    readonly rested: number;
    readonly soon: number;
}

export interface Takes {
    readonly clips: readonly string[];
    readonly every: number;
    readonly voice: string;
}

export function join_lines(first: Line, second: Line, from: number): Line {
    assert(first.every === 0, 'a line that goes round never ends');
    assert(first.items.every((note) => note.from < from), 'the second line starts too early');
    assert(second.every > 0, 'the second line goes round');

    const rounds = [from, from + second.every].flatMap((start) => (
        second.items.map((note) => ({ ...note, from: start + note.from }))
    ));

    return write_line([...first.items, ...rounds], 0);
}

export function join_takes(score: Score, { clips, every, voice }: Takes): Line {
    assert(clips.length > 0, 'a voice plays at least one take');
    assert(clips.every((clip) => score[clip] !== undefined), 'a take was never written down');
    assert(every >= 0, 'takes follow each other forwards');
    assert(voice.length > 0, 'a voice has a name');

    const notes = clips.flatMap((clip, take) => (score[clip]?.[voice] ?? []).map(
        ([from = 0, pitch = 0, long = 0, force = 0, finger = 0]): Note => ({
            finger,
            force,
            from: Math.max(0, take * every + from),
            long,
            pitch,
        }),
    ));

    return write_line(notes, clips.length * every);
}

export function read_air({ every, phrases }: Line<Timed>, time: number): number {
    assert(phrases.length > 0, 'there is nothing to play');
    assert(every >= 0, 'a line goes round forwards');
    assert(Number.isFinite(time), 'a clock shows a time');

    const { last, late, rested, soon } = read_turn(phrases, every, time);

    if (rested === 0) return mix(1, AIR_LEAST, clamp(late / last.long, 0, 1));

    const wide = Math.min(BREATH_MOST, rested + soon);

    return mix(AIR_LEAST, 1, smooth(-wide, -wide * 0.05, -soon));
}

export function read_height({ every, items }: Line, time: number, wide = NEAR): number {
    assert(items.length > 0, 'there is nothing to play');
    assert(every >= 0, 'a line goes round forwards');
    assert(Number.isFinite(time), 'a clock shows a time');
    assert(wide > 0, 'one note leads to the next');

    const spot = every > 0 ? (time % every + every) % every : time;
    let [sum, weight] = [0, 0];

    for (const { from, long, pitch } of items) {
        const apart = Math.abs(spot - from - long / 2);
        const far = Math.max(0, Math.min(apart, Math.abs(every - apart)) - long / 2);
        const near = (far ** 2 + wide ** 2) ** -2;
        sum += pitch * near;
        weight += near;
    }

    assert(weight > 0, 'some note is the nearest');

    return sum / weight;
}

export function read_line<Item extends Timed>(line: Line<Item>, time: number): Reading<Item> {
    assert(line.items.length > 0, 'there is nothing to play');
    assert(Number.isFinite(time), 'a clock shows a time');

    return read_turn(line.items, line.every, time);
}

export function read_loud({ last, late, rested }: Reading): number {
    assert(last.force >= 0, 'a note is never softer than silence');
    assert(late >= 0, 'a note is heard after it is played');
    assert(rested >= 0, 'a rest follows a note');

    return last.force * Math.exp(-rested * 9) * (0.55 + 0.45 * Math.exp(-late * 5));
}

export function read_swell(
    { every, items }: Pick<Line, 'every' | 'items'>,
    time: number,
    wide = SWELL_WIDE,
): number {
    assert(every >= 0, 'a line goes round forwards');
    assert(items.length <= NOTES_MOST, 'a line is too long to play');
    assert(Number.isFinite(time), 'a clock shows a time');
    assert(wide > 0, 'a note swells for a while');

    const early = wide * 4;
    let most = 0;

    for (const { from, long } of items) {
        const apart = time - from - wide;
        const late = every > 0 ? ((apart + early) % every + every) % every - early : apart;
        const swell = Math.exp(-((late / (late < 0 ? wide : wide * 2.5)) ** 2));
        const over = Math.max(0, late + wide - long);
        const held = late < 0 ? 0 : SWELL_HELD * Math.exp(-((over / wide) ** 2));
        most = Math.max(most, swell, held);
    }

    assert(most <= 1, 'a note is never louder than itself');

    return most;
}

export function read_ready({ rested, soon }: Reading<Timed>, lead: number): number {
    assert(rested >= 0, 'a rest follows a note');
    assert(soon >= 0, 'the next note is still to come');
    assert(lead > 0, 'a player gets ready before a note');

    return Math.max(1 - smooth(0.5, 1.4, rested), smooth(-lead - 0.7, -lead, -soon));
}

export function write_line<Item extends Timed>(
    items: readonly Item[],
    every: number,
): Line<Item> {
    assert(items.length > 0, 'there is nothing to play');
    assert(items.length <= NOTES_MOST, 'a line is too long to play');
    assert(items.every(({ from }) => from >= 0), 'a note starts before its line does');
    assert(items.every(({ long }) => long > 0), 'a note takes some time');
    assert(every >= 0, 'a line goes round forwards');

    const sorted = [...items].sort((one, other) => one.from - other.from);

    if (every > 0) {
        assert(at(sorted, sorted.length - 1).from < every, 'a note starts after its line is over');
    }

    return Object.freeze({
        every,
        items: Object.freeze(sorted),
        phrases: Object.freeze(find_phrases(sorted, every)),
    });
}

function find_phrases(items: readonly Timed[], every: number): readonly Timed[] {
    assert(items.length > 0, 'there is nothing to play');
    assert(every >= 0, 'a line goes round forwards');

    const phrases: Timed[] = [];
    let start = at(items, 0).from;
    let until = start;

    for (const { from, long } of items) {
        if (from - until >= BREATH_LEAST) {
            phrases.push({ from: start, long: until - start });
            start = from;
        }

        until = Math.max(until, from + long);
    }

    phrases.push({ from: start, long: until - start });

    const [first, last] = [at(phrases, 0), at(phrases, phrases.length - 1)];
    const wrapped = every + first.from - last.from;

    if (every === 0) return phrases;
    if (wrapped - last.long >= BREATH_LEAST) return phrases;
    if (phrases.length === 1) return [{ from: first.from, long: every }];

    return [...phrases.slice(1, -1), { from: last.from, long: wrapped + first.long }];
}

function read_turn<Item extends Timed>(
    items: readonly Item[],
    every: number,
    time: number,
): Reading<Item> {
    assert(items.length > 0, 'there is nothing to play');
    assert(every >= 0, 'a line goes round forwards');
    assert(Number.isFinite(time), 'a clock shows a time');

    const count = items.length;
    const round = every > 0 ? Math.max(0, Math.floor(time / every)) : 0;
    const spot = time - round * every;
    const begun = items.filter(({ from }) => from <= spot).length;
    const last = at(items, (begun + count - 1) % count);
    const next = at(items, begun % count);
    const late = spot - last.from + (begun === 0 ? every : 0);
    const soon = next.from - spot + (begun === count ? every : 0);
    const is_over = every === 0 && begun === count;
    const is_waiting = round === 0 && begun === 0;

    return {
        last: is_waiting ? next : last,
        late: is_waiting ? NEVER : late,
        next: is_over ? last : next,
        rested: is_waiting ? NEVER : Math.max(0, late - last.long),
        soon: is_over ? NEVER : soon,
    };
}
