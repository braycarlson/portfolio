import { clearCache, prepareWithSegments, type PreparedTextWithSegments } from '@chenglou/pretext';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { PageStep } from './content';

const ARROW = 1.4;
const BREAK = 0.13;
const BREAK_IN_WORD = 0.5;
const BREAK_SMALL_WORD = 0.22;
const BREAKS_MAX = 200;
const ENDING_LEAST = 0.4;
const ENDING_WEIGHT = 4;
const GAP = 0.36;
const HEADING_WEIGHT = 2;
const LEADING = 1.38;
const LEADING_HEADING = 1.12;
const LONGEST = 32;
const SHRINK_MOST = 0.9;
const SMALL_WORD = 3;
const SPILL = 1000;
const TEXTS_MAX = 1000;
const USUAL = 0.95;

const BREAKS: Readonly<Record<string, number>> = Object.freeze({
    '!': 0,
    ',': 0.05,
    '.': 0,
    ':': 0,
    ';': 0.05,
    '?': 0,
});

const HERE: Path = Object.freeze({ cost: 0, starts: Object.freeze([]) });
const NOWHERE: Path = Object.freeze({ cost: Infinity, starts: Object.freeze([]) });

export interface Block {
    readonly leading: number;
    readonly lines: readonly Line[];
    readonly size: number;
    readonly top: number;
}

export interface Face {
    readonly family: string;
    readonly weight: string;
}

export interface Line {
    readonly indent: number;
    readonly words: string;
}

export interface Note {
    readonly heading: Block;
    readonly height: number;
    readonly text: Block;
}

export interface Room {
    readonly corner: Pair;
    readonly heading: Face & { readonly scale: number };
    readonly size: number;
    readonly text: Face;
    readonly width: number;
}

interface Break {
    readonly cost: number;
    readonly end: number;
    readonly letters: number;
    readonly start: number;
}

interface Path {
    readonly cost: number;
    readonly starts: readonly number[];
}

interface Row {
    readonly paths: readonly Path[];
    readonly read_price: (width: number, is_last: boolean) => number;
}

interface RowPlace {
    readonly count: number;
    readonly room: Room;
    readonly writing: Writing;
}

interface Writing {
    readonly after: string;
    readonly face: Face;
    readonly is_even: boolean;
    readonly leading: number;
    readonly size: number;
    readonly tail: number;
    readonly top: number;
    readonly words: string;
}

export class Typesetter {
    private readonly texts = new Map<string, readonly Break[]>();

    public find_tall(steps: readonly PageStep[], room: Room): number {
        assert(steps.length > 0, 'there is nothing to say');
        assert(room.width > 0, 'there is no room for words');

        const longest = find_longest(steps);
        const heights = longest.map((step) => this.find_height(step, room, room.size));
        const ordered = [...heights].sort((one, other) => other - one);
        const rare = steps.length - Math.ceil(steps.length * USUAL);
        const usual = at(ordered, rare);

        const most = longest.reduce((tall, step, index) => {
            if (at(heights, index) <= usual) return tall;
            return Math.max(tall, this.find_height(step, room, find_least(room)));
        }, usual);

        return most - usual > room.size * LEADING ? usual : most;
    }

    public fit_step(step: PageStep, room: Room, tall: number): Note {
        assert(step.text.length > 0, 'there is nothing to say');
        assert(room.width > 0, 'there is no room for words');
        assert(tall > 0, 'there is no room for words');

        const least = find_least(room);
        assert(least <= room.size, 'the words grow when they shrink');

        let { size } = room;

        while (size > least) {
            if (this.find_height(step, room, size) <= tall) break;

            size -= 1;
        }

        return this.set_note(step, room, size);
    }

    public forget_fonts(): void {
        clearCache();
        this.texts.clear();
        assert(this.texts.size === 0, 'a font is remembered');
    }

    private count_lines(writing: Writing, room: Room): number {
        assert(writing.words.length > 0, 'nothing is written');
        assert(room.width > room.corner[0], 'the portrait leaves no room for words');

        const breaks = this.read_breaks(writing);
        const last = breaks.length - 1;
        let count = 0;
        let first = 0;

        while (first < last) {
            const next = find_next(breaks, first, { count, room, writing });

            if (next === first) return find_starts(breaks, writing, room).length;

            count += 1;
            first = next;
        }

        assert(count > 0, 'nothing is written');

        return count;
    }

    private find_height(step: PageStep, room: Room, size: number): number {
        assert(size >= find_least(room), 'the words are too small to read');
        assert(step.text.length > 0, 'there is nothing to say');

        const above = write_heading(step, room, size);
        const high = this.count_lines(above, room) * above.leading;
        const below = write_text(step, room, size, high);
        const low = below.top + this.count_lines(below, room) * below.leading;

        return Math.max(low, room.corner[1]);
    }

    private read_breaks({ face, size, words }: Writing): readonly Break[] {
        assert(face.family.length > 0, 'the words have no font');
        assert(Number.isInteger(size), 'the words are measured in whole pixels');
        assert(words.length > 0, 'nothing is written');

        const font = `${face.weight} ${size}px ${face.family}`;
        const key = `${font} ${words}`;
        const known = this.texts.get(key);

        if (known) return known;
        if (this.texts.size >= TEXTS_MAX) this.texts.clear();

        const prepared = prepareWithSegments(words, font);
        assert(prepared.segments.join('') === words, 'a letter is lost');

        const breaks = find_breaks(prepared);
        this.texts.set(key, breaks);

        return breaks;
    }

    private set_note(step: PageStep, room: Room, size: number): Note {
        assert(step.text.length > 0, 'there is nothing to say');
        assert(size >= find_least(room), 'the words are too small to read');

        const above = this.write(room, write_heading(step, room, size));
        const high = above.lines.length * above.leading;
        const below = this.write(room, write_text(step, room, size, high));
        const low = below.top + below.lines.length * below.leading;

        return { heading: above, height: Math.max(low, room.corner[1]), text: below };
    }

    private write(room: Room, writing: Writing): Block {
        assert(room.width > room.corner[0], 'the portrait leaves no room for words');
        assert(writing.words.length > 0, 'nothing is written');

        const { after, leading, size, top, words } = writing;
        const starts = find_starts(this.read_breaks(writing), writing, room);
        const written = words + after;

        const lines = starts.map((start, index) => ({
            indent: find_indent(writing, room.corner, index),
            words: written.slice(start, starts[index + 1]),
        }));

        assert(lines.length > 0, 'nothing is written');

        return { leading, lines, size, top };
    }
}

function find_breaks({ kinds, segments, widths }: PreparedTextWithSegments): readonly Break[] {
    assert(segments.length > 0, 'nothing is written');
    assert(kinds.length === segments.length, 'nobody knows what a segment is');
    assert(widths.length === segments.length, 'a segment has no width');

    const breaks: Break[] = [{ cost: 0, end: 0, letters: 0, start: 0 }];
    let letters = 0;
    let width = 0;

    for (const [index, segment] of segments.entries()) {
        const before = width;
        letters += segment.length;
        width += at(widths, index);

        if (kinds[index + 1] === 'space') continue;

        const is_space = kinds[index] === 'space';
        const cost = is_space ? price_word(at(segments, index - 1)) : BREAK_IN_WORD;
        breaks.push({ cost, end: is_space ? before : width, letters, start: width });
    }

    return breaks;
}

function find_indent({ leading, top }: Writing, [wide, tall]: Pair, index: number): number {
    assert(leading > 0, 'the lines have no height');
    assert(Math.min(top, wide, tall) >= 0, 'the portrait stands outside of the box');
    assert(index >= 0, 'the lines are counted from zero');

    return top + index * leading < tall ? wide : 0;
}

function find_least({ size }: Room): number {
    assert(size > 0, 'the words have no size');

    return Math.ceil(size * SHRINK_MOST);
}

function find_longest(steps: readonly PageStep[]): readonly PageStep[] {
    assert(steps.length > 0, 'there is nothing to say');
    assert(steps.every(({ text }) => text.length > 0), 'a step says nothing');

    const known = [...steps].sort((one, other) => weigh(other) - weigh(one));

    return known.slice(0, LONGEST);
}

function find_next(
    breaks: readonly Break[],
    first: number,
    { count, room, writing }: RowPlace,
): number {
    assert(first < breaks.length - 1, 'the words are over');
    assert(count >= 0, 'the lines are counted from zero');
    assert(room.width > room.corner[0], 'the portrait leaves no room for words');
    assert(writing.leading > 0, 'the lines have no height');

    const indent = find_indent(writing, room.corner, count);
    const { start } = at(breaks, first);
    let next = first;

    for (let index = first + 1; index < breaks.length; index += 1) {
        const wide = indent + at(breaks, index).end - start;
        const is_last = index === breaks.length - 1;

        if (price_line(writing, [wide, room.width], is_last) >= SPILL) break;

        next = index;
    }

    return next;
}

function find_path({ paths, read_price }: Row, breaks: readonly Break[], index: number): Path {
    assert(paths.length === breaks.length, 'a break has no path');
    assert(typeof read_price === 'function', 'the lines have no price');
    assert(index < breaks.length, 'the words are over');

    const { cost, end } = at(breaks, index);
    const is_last = index === breaks.length - 1;
    let best = NOWHERE;

    for (let first = index - 1; first >= 0; first -= 1) {
        const before = at(paths, first);
        const price = read_price(end - at(breaks, first).start, is_last);
        const total = before.cost + price + (is_last ? 0 : cost);

        if (total < best.cost) best = { cost: total, starts: [...before.starts, first] };
        if (price >= SPILL) break;
    }

    return best;
}

function find_starts(
    breaks: readonly Break[],
    writing: Writing,
    { corner, width }: Room,
): readonly number[] {
    assert(breaks.length > 1, 'nothing is written');
    assert(breaks.length <= BREAKS_MAX, 'the words never end');
    assert(writing.leading >= writing.size, 'the lines lie on one another');
    assert(width > corner[0], 'the portrait leaves no room for words');

    let best = NOWHERE;
    let paths = breaks.map((_, index) => (index === 0 ? HERE : NOWHERE));

    for (let count = 0; count < breaks.length - 1; count += 1) {
        const indent = find_indent(writing, corner, count);

        function read_price(wide: number, is_last: boolean): number {
            assert(wide >= 0, 'the line ends before it begins');

            return price_line(writing, [indent + wide, width], is_last);
        }

        const row = { paths, read_price };
        paths = breaks.map((_, index) => find_path(row, breaks, index));
        const path = at(paths, paths.length - 1);

        if (path.cost < best.cost) best = path;
        if (best.cost < SPILL) break;
    }

    assert(best.starts.length > 0, 'the words have no end');

    return best.starts.map((start) => at(breaks, start).letters);
}

function price_line(writing: Writing, [wide, width]: Pair, is_last: boolean): number {
    assert(writing.tail >= 0, 'the arrow has no size');
    assert(wide >= 0, 'the line ends before it begins');
    assert(width > 0, 'there is no room for words');

    const share = wide / width;
    const share_needed = is_last ? share + writing.tail / width : share;
    const is_ending = is_last && !writing.is_even;
    const missing = is_ending ? Math.max(0, ENDING_LEAST - share) : 1 - share;
    const loose = (is_ending ? ENDING_WEIGHT : 1) * missing ** 2;
    const price = share_needed > 1 ? SPILL * share_needed ** 2 : loose;
    assert(price >= 0, 'no line is better than a full one');

    return price;
}

function price_word(word: string): number {
    assert(word.length > 0, 'a line ends without a word');

    const usual = word.length > SMALL_WORD ? BREAK : BREAK_SMALL_WORD;

    return BREAKS[word.slice(-1)] ?? usual;
}

function weigh({ heading, text }: PageStep): number {
    assert(heading.length > 0, 'the step has no heading');
    assert(text.length > 0, 'there is nothing to say');

    return HEADING_WEIGHT * heading.length + text.length;
}

function write_heading({ heading }: PageStep, room: Room, size: number): Writing {
    assert(heading.length > 0, 'the step has no heading');
    assert(room.heading.scale > 0, 'the heading has no size');
    assert(size > 0, 'the words have no size');

    const title = Math.round(size * room.heading.scale);

    return {
        after: ' ',
        face: room.heading,
        is_even: true,
        leading: Math.round(title * LEADING_HEADING),
        size: title,
        tail: 0,
        top: 0,
        words: heading,
    };
}

function write_text({ text }: PageStep, room: Room, size: number, high: number): Writing {
    assert(text.length > 0, 'there is nothing to say');
    assert(room.width > 0, 'there is no room for words');
    assert(size > 0, 'the words have no size');
    assert(high > 0, 'the text stands on its heading');

    return {
        after: '',
        face: room.text,
        is_even: false,
        leading: Math.round(size * LEADING),
        size,
        tail: Math.round(size * ARROW),
        top: high + Math.round(size * GAP),
        words: text,
    };
}
