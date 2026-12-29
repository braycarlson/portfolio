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
    assert(first.every === 0, 'the loop length of the first line is not 0');
    assert(first.items.every((note) => note.from < from), 'the second line starts too early');
    assert(second.every > 0, 'the loop length of the second line is not positive');

    const rounds = [from, from + second.every].flatMap((start) => (
        second.items.map((note) => ({ ...note, from: start + note.from }))
    ));

    return write_line([...first.items, ...rounds], 0);
}

export function join_takes(score: Score, { clips, every, voice }: Takes): Line {
    assert(clips.length > 0, 'the list of clips is empty');
    assert(clips.every((clip) => score[clip] !== undefined), 'a clip is missing from the score');
    assert(every >= 0, 'the interval between the clips is negative');
    assert(voice.length > 0, 'the voice name is empty');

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
    assert(phrases.length > 0, 'the list of phrases is empty');
    assert(every >= 0, 'the loop length is negative');
    assert(Number.isFinite(time), 'the time is not finite');

    const { last, late, rested, soon } = read_turn(phrases, every, time);

    if (rested === 0) return mix(1, AIR_LEAST, clamp(late / last.long, 0, 1));

    const wide = Math.min(BREATH_MOST, rested + soon);

    return mix(AIR_LEAST, 1, smooth(-wide, -wide * 0.05, -soon));
}

export function read_height({ every, items }: Line, time: number, wide = NEAR): number {
    assert(items.length > 0, 'the list of items is empty');
    assert(every >= 0, 'the loop length is negative');
    assert(Number.isFinite(time), 'the time is not finite');
    assert(wide > 0, 'the smoothing width is not positive');

    const spot = every > 0 ? (time % every + every) % every : time;
    let [sum, weight] = [0, 0];

    for (const { from, long, pitch } of items) {
        const apart = Math.abs(spot - from - long / 2);
        const far = Math.max(0, Math.min(apart, Math.abs(every - apart)) - long / 2);
        const near = (far ** 2 + wide ** 2) ** -2;
        sum += pitch * near;
        weight += near;
    }

    assert(weight > 0, 'the sum of the weights is not positive');

    return sum / weight;
}

export function read_line<Item extends Timed>(line: Line<Item>, time: number): Reading<Item> {
    assert(line.items.length > 0, 'the line has no items');
    assert(Number.isFinite(time), 'the time is not finite');

    return read_turn(line.items, line.every, time);
}

export function read_loud({ last, late, rested }: Reading): number {
    assert(last.force >= 0, 'the force of the last note is negative');
    assert(late >= 0, 'the time since the last note is negative');
    assert(rested >= 0, 'the rest time is negative');

    return last.force * Math.exp(-rested * 9) * (0.55 + 0.45 * Math.exp(-late * 5));
}

export function read_swell(
    { every, items }: Pick<Line, 'every' | 'items'>,
    time: number,
    wide = SWELL_WIDE,
): number {
    assert(every >= 0, 'the loop length is negative');
    assert(items.length <= NOTES_MOST, 'the number of items exceeds the limit');
    assert(Number.isFinite(time), 'the time is not finite');
    assert(wide > 0, 'the width of the swell is not positive');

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

    assert(most <= 1, 'the swell is greater than 1');

    return most;
}

export function read_ready({ rested, soon }: Reading<Timed>, lead: number): number {
    assert(rested >= 0, 'the rest time is negative');
    assert(soon >= 0, 'the time until the next note is negative');
    assert(lead > 0, 'the lead time is not positive');

    return Math.max(1 - smooth(0.5, 1.4, rested), smooth(-lead - 0.7, -lead, -soon));
}

export function write_line<Item extends Timed>(
    items: readonly Item[],
    every: number,
): Line<Item> {
    assert(items.length > 0, 'the list of items is empty');
    assert(items.length <= NOTES_MOST, 'the number of items exceeds the limit');
    assert(items.every(({ from }) => from >= 0), 'the start time of an item is negative');
    assert(items.every(({ long }) => long > 0), 'the duration of an item is not positive');
    assert(every >= 0, 'the loop length is negative');

    const sorted = [...items].sort((one, other) => one.from - other.from);

    if (every > 0) {
        assert(at(sorted, sorted.length - 1).from < every, 'an item starts after the loop ends');
    }

    return Object.freeze({
        every,
        items: Object.freeze(sorted),
        phrases: Object.freeze(find_phrases(sorted, every)),
    });
}

function find_phrases(items: readonly Timed[], every: number): readonly Timed[] {
    assert(items.length > 0, 'the list of items is empty');
    assert(every >= 0, 'the loop length is negative');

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
    assert(items.length > 0, 'the list of items is empty');
    assert(every >= 0, 'the loop length is negative');
    assert(Number.isFinite(time), 'the time is not finite');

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
