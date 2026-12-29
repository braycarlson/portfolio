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
const LEADING = 1.38;
const LEADING_HEADING = 1.12;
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
        assert(steps.length > 0, 'the list of steps is empty');
        assert(room.width > 0, 'the width of the text box is not positive');

        const heights = steps.map((step) => this.find_height(step, room, room.size));
        const ordered = [...heights].sort((one, other) => other - one);
        const rare = steps.length - Math.ceil(steps.length * USUAL);
        const usual = at(ordered, rare);

        const most = steps.reduce((tall, step, index) => {
            if (at(heights, index) <= usual) return tall;
            return Math.max(tall, this.find_height(step, room, find_least(room)));
        }, usual);

        return most - usual > room.size * LEADING ? usual : most;
    }

    public fit_step(step: PageStep, room: Room, tall: number): Note {
        assert(step.text.length > 0, 'the text of the step is empty');
        assert(room.width > 0, 'the width of the text box is not positive');
        assert(tall > 0, 'the available height is not positive');

        const least = find_least(room);
        assert(least <= room.size, 'the minimum font size is greater than the usual size');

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
        assert(this.texts.size === 0, 'the text cache is not empty');
    }

    private count_lines(writing: Writing, room: Room): number {
        assert(writing.words.length > 0, 'the text is empty');
        assert(room.width > room.corner[0], 'the text box is not wider than the portrait');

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

        assert(count > 0, 'the number of lines is not positive');

        return count;
    }

    private find_height(step: PageStep, room: Room, size: number): number {
        assert(size >= find_least(room), 'the font size is less than the minimum');
        assert(step.text.length > 0, 'the text of the step is empty');

        const above = write_heading(step, room, size);
        const high = this.count_lines(above, room) * above.leading;
        const below = write_text(step, room, size, high);
        const low = below.top + this.count_lines(below, room) * below.leading;

        return Math.max(low, room.corner[1]);
    }

    private read_breaks({ face, size, words }: Writing): readonly Break[] {
        assert(face.family.length > 0, 'the font family is empty');
        assert(Number.isInteger(size), 'the font size is not an integer');
        assert(words.length > 0, 'the text is empty');

        const font = `${face.weight} ${size}px ${face.family}`;
        const key = `${font} ${words}`;
        const known = this.texts.get(key);

        if (known) return known;
        if (this.texts.size >= TEXTS_MAX) this.texts.clear();

        const prepared = prepareWithSegments(words, font);
        assert(prepared.segments.join('') === words, 'the segments do not match the text');

        const breaks = find_breaks(prepared);
        this.texts.set(key, breaks);

        return breaks;
    }

    private set_note(step: PageStep, room: Room, size: number): Note {
        assert(step.text.length > 0, 'the text of the step is empty');
        assert(size >= find_least(room), 'the font size is less than the minimum');

        const above = this.write(room, write_heading(step, room, size));
        const high = above.lines.length * above.leading;
        const below = this.write(room, write_text(step, room, size, high));
        const low = below.top + below.lines.length * below.leading;

        return { heading: above, height: Math.max(low, room.corner[1]), text: below };
    }

    private write(room: Room, writing: Writing): Block {
        assert(room.width > room.corner[0], 'the text box is not wider than the portrait');
        assert(writing.words.length > 0, 'the text is empty');

        const { after, leading, size, top, words } = writing;
        const starts = find_starts(this.read_breaks(writing), writing, room);
        const written = words + after;

        const lines = starts.map((start, index) => ({
            indent: find_indent(writing, room.corner, index),
            words: written.slice(start, starts[index + 1]),
        }));

        assert(lines.length > 0, 'the list of lines is empty');

        return { leading, lines, size, top };
    }
}

function find_breaks({ kinds, segments, widths }: PreparedTextWithSegments): readonly Break[] {
    assert(segments.length > 0, 'the list of segments is empty');
    assert(kinds.length === segments.length, 'the numbers of kinds and segments differ');
    assert(widths.length === segments.length, 'the numbers of widths and segments differ');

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
    assert(leading > 0, 'the line height is not positive');
    assert(Math.min(top, wide, tall) >= 0, 'the top of the text or the portrait size is negative');
    assert(index >= 0, 'the line index is negative');

    return top + index * leading < tall ? wide : 0;
}

function find_least({ size }: Room): number {
    assert(size > 0, 'the font size is not positive');

    return Math.ceil(size * SHRINK_MOST);
}

function find_next(
    breaks: readonly Break[],
    first: number,
    { count, room, writing }: RowPlace,
): number {
    assert(first < breaks.length - 1, 'the start of the line is not before the last break');
    assert(count >= 0, 'the number of lines is negative');
    assert(room.width > room.corner[0], 'the text box is not wider than the portrait');
    assert(writing.leading > 0, 'the line height is not positive');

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
    assert(paths.length === breaks.length, 'the numbers of paths and breaks differ');
    assert(typeof read_price === 'function', 'the read_price callback is not a function');
    assert(index < breaks.length, 'the break index is out of range');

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
    assert(breaks.length > 1, 'the text has fewer than 2 breaks');
    assert(breaks.length <= BREAKS_MAX, 'the number of breaks exceeds the maximum');
    assert(writing.leading >= writing.size, 'the line height is less than the font size');
    assert(width > corner[0], 'the text box is not wider than the portrait');

    let best = NOWHERE;
    let paths = breaks.map((_, index) => (index === 0 ? HERE : NOWHERE));

    for (let count = 0; count < breaks.length - 1; count += 1) {
        const indent = find_indent(writing, corner, count);

        function read_price(wide: number, is_last: boolean): number {
            assert(wide >= 0, 'the line width is negative');

            return price_line(writing, [indent + wide, width], is_last);
        }

        const row = { paths, read_price };
        paths = breaks.map((_, index) => find_path(row, breaks, index));
        const path = at(paths, paths.length - 1);

        if (path.cost < best.cost) best = path;
        if (best.cost < SPILL) break;
    }

    assert(best.starts.length > 0, 'the list of line starts is empty');

    return best.starts.map((start) => at(breaks, start).letters);
}

function price_line(writing: Writing, [wide, width]: Pair, is_last: boolean): number {
    assert(writing.tail >= 0, 'the width of the arrow is negative');
    assert(wide >= 0, 'the line width is negative');
    assert(width > 0, 'the width of the text box is not positive');

    const share = wide / width;
    const share_needed = is_last ? share + writing.tail / width : share;
    const is_ending = is_last && !writing.is_even;
    const missing = is_ending ? Math.max(0, ENDING_LEAST - share) : 1 - share;
    const loose = (is_ending ? ENDING_WEIGHT : 1) * missing ** 2;
    const price = share_needed > 1 ? SPILL * share_needed ** 2 : loose;
    assert(price >= 0, 'the price of the line is negative');

    return price;
}

function price_word(word: string): number {
    assert(word.length > 0, 'the word is empty');

    const usual = word.length > SMALL_WORD ? BREAK : BREAK_SMALL_WORD;

    return BREAKS[word.slice(-1)] ?? usual;
}

function write_heading({ heading }: PageStep, room: Room, size: number): Writing {
    assert(heading.length > 0, 'the heading of the step is empty');
    assert(room.heading.scale > 0, 'the scale of the heading is not positive');
    assert(size > 0, 'the font size is not positive');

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
    assert(text.length > 0, 'the text of the step is empty');
    assert(room.width > 0, 'the width of the text box is not positive');
    assert(size > 0, 'the font size is not positive');
    assert(high > 0, 'the height of the heading is not positive');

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
