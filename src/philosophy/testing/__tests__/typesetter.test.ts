import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { close_browser, open_canvas } from '@/composables/__tests__/browser';
import { at } from '@/philosophy/engine/vector';
import { PAGES, type PageStep } from '../content';
import { Typesetter, type Block, type Room } from '../typesetter';

const ARROW = 1.4;
const BROAD = 'mwMW';
const LETTER = 0.5;
const LETTER_BROAD = 0.8;
const LETTER_SLIM = 0.28;
const MARKS = '.,:;!?';
const NEAR = 0.01;
const SLIM = ' .,:;!?’ijlft';
const SMALL = 3;
const STOPS = '.?!:';

const FACES = Object.freeze({
    heading: { family: 'High', scale: 1.5, weight: '400' },
    text: { family: 'Face', weight: '500' },
});

const ROOMS: Readonly<Record<string, Room>> = Object.freeze({
    'a phone': { ...FACES, corner: [126, 122], size: 18, width: 336 },
    'a small phone': { ...FACES, corner: [110, 100], size: 18, width: 276 },
    'a wide screen': { ...FACES, corner: [0, 0], size: 22, width: 756 },
});

const STEPS = Object.freeze(PAGES.flatMap(({ steps }) => steps));

function ends_sentence(line: string): boolean {
    assert(line.length > 0, 'the line is empty');

    return STOPS.includes(line.slice(-1));
}

function ends_small(line: string): boolean {
    assert(line.length > 0, 'the line is empty');

    const word = line.slice(line.lastIndexOf(' ') + 1);

    return word.length <= SMALL && !MARKS.includes(word.slice(-1));
}

function fill({ size, top, leading }: Block, words: string, room: Room, tail: number): string[] {
    assert(leading >= size, 'the line height is less than the font size');
    assert(room.width > room.corner[0], 'the text box is not wider than the portrait');
    assert(tail >= 0, 'the width of the arrow is negative');
    assert(top >= 0, 'the top of the block is negative');
    assert(words.length > 0, 'the text is empty');

    const list = words.split(' ');
    const lines = [''];

    for (const [index, word] of list.entries()) {
        const before = at(lines, lines.length - 1);
        const line = before ? `${before} ${word}` : word;
        const is_beside = top + (lines.length - 1) * leading < room.corner[1];
        const indent = is_beside ? room.corner[0] : 0;
        const wide = measure(line, size) + (index === list.length - 1 ? tail : 0);
        const is_full = before !== '' && indent + wide > room.width;

        if (is_full) {
            lines.push(word);
        } else {
            lines[lines.length - 1] = line;
        }
    }

    return lines;
}

function find_high(typesetter: Typesetter, step: PageStep, room: Room): number {
    assert(typesetter !== null, 'the typesetter is null');
    assert(step.text.length > 0, 'the text of the step is empty');
    assert(room.width > 0, 'the width of the text box is not positive');

    return typesetter.fit_step(step, room, Infinity).height;
}

function measure(text: string, size: number): number {
    assert(size > 0, 'the font size is not positive');
    assert(text.length > 0, 'the text is empty');

    return [...text].reduce((sum, letter) => sum + size * measure_letter(letter), 0);
}

function measure_letter(letter: string): number {
    assert(letter.length > 0, 'the letter is empty');

    if (SLIM.includes(letter)) return LETTER_SLIM;
    return BROAD.includes(letter) ? LETTER_BROAD : LETTER;
}

function read_size(font: string): number {
    assert(font.includes('px '), 'the font has no size in pixels');

    const size = Number.parseFloat(at(font.split(' '), 1));
    assert(size > 0, 'the font size is not positive');

    return size;
}

beforeAll(() => {
    open_canvas((font, text) => measure(text, read_size(font)));
    new Typesetter().forget_fonts();
});

afterAll(() => {
    close_browser();
    new Typesetter().forget_fonts();
});

describe.each(Object.entries(ROOMS))('the text on %s', (_, room) => {
    const typesetter = new Typesetter();

    function write(): readonly (readonly [string, Block, number])[] {
        const tall = typesetter.find_tall(STEPS, room);

        return STEPS.flatMap((step) => {
            const { heading, text } = typesetter.fit_step(step, room, tall);

            return [
                [step.heading, heading, 0],
                [step.text, text, Math.round(text.size * ARROW)],
            ] as const;
        });
    }

    test('contains all words in the original order', () => {
        for (const [words, { lines }] of write()) {
            expect(lines.map((line) => line.words).join('').trimEnd()).toBe(words);
            expect(lines.slice(1).every((line) => !line.words.startsWith(' '))).toBe(true);
        }
    });

    test('fits into the box with room for the arrow after the last line', () => {
        for (const [, { lines, size }, tail] of write()) {
            const ends = lines.map(({ indent, words }, index) => (
                indent + measure(words.trimEnd(), size) + (index === lines.length - 1 ? tail : 0)
            ));

            expect(Math.max(...ends)).toBeLessThanOrEqual(room.width + NEAR);
        }
    });

    test('only the lines beside the portrait are indented', () => {
        for (const [, { leading, lines, top }] of write()) {
            const beside = lines.map((__, index) => top + index * leading < room.corner[1]);

            expect(lines.map(({ indent }) => indent)).toEqual(
                beside.map((is_beside) => (is_beside ? room.corner[0] : 0)),
            );
        }
    });

    test('the heading and the lines of the text do not overlap', () => {
        const blocks = write().map(([, block]) => block);

        for (let index = 0; index < blocks.length; index += 2) {
            const [heading, text] = [at(blocks, index), at(blocks, index + 1)];
            expect(text.top).toBeGreaterThan(heading.top + heading.lines.length * heading.leading);
            expect(text.leading).toBeGreaterThan(text.size);
            expect(heading.leading).toBeGreaterThan(heading.size);
        }
    });

    test('has no more lines than greedy line breaking', () => {
        for (const [words, block, tail] of write()) {
            const filled = fill(block, words, room, tail);
            expect(block.lines.length).toBeLessThanOrEqual(filled.length);

            if (!words.includes('-')) expect(block.lines.length).toBe(filled.length);
        }
    });

    test('breaks more after sentences and less after short words than greedy line breaking', () => {
        const written = write();

        const ours = written.flatMap(([, { lines }]) => (
            lines.slice(0, -1).map((line) => line.words.trimEnd())
        ));

        const his = written.flatMap(([words, block, tail]) => (
            fill(block, words, room, tail).slice(0, -1)
        ));

        expect(ours.filter(ends_sentence).length).toBeGreaterThan(his.filter(ends_sentence).length);
        expect(ours.filter(ends_small).length).toBeLessThan(his.filter(ends_small).length);
    });

    test('fit_step returns the largest font size that fits the height', () => {
        const least = Math.ceil(room.size * 0.9);
        const sizes = Array.from({ length: room.size - least + 1 }, (__, step) => room.size - step);

        for (const step of STEPS) {
            const highs = sizes.map((size) => find_high(typesetter, step, { ...room, size }));

            for (const tall of [...highs, 120, 200, 300]) {
                const index = highs.findIndex((high) => high <= tall);
                const { height, text } = typesetter.fit_step(step, room, tall);
                expect(text.size).toBe(sizes.at(index) ?? 0);
                expect(height).toBe(highs.at(index) ?? 0);
            }
        }
    });

    test('find_tall returns a height that fits almost all texts at full size', () => {
        const tall = typesetter.find_tall(STEPS, room);
        const notes = STEPS.map((step) => typesetter.fit_step(step, room, tall));
        const full = notes.filter(({ text }) => text.size === room.size);
        const high = notes.filter(({ height }) => height > tall);

        expect(high.length).toBeLessThanOrEqual(STEPS.length * 0.05);
        expect(notes.every(({ text }) => text.size >= room.size * 0.9)).toBe(true);
        expect(full.length).toBeGreaterThanOrEqual(STEPS.length * 0.9);
        expect(tall).toBeGreaterThanOrEqual(room.corner[1]);
    });
});

describe('a text box with a variable size', () => {
    const typesetter = new Typesetter();
    const widths = Array.from({ length: 24 }, (_, index) => 260 + index * 20);

    test.each(widths)('contains all words at a width of %i pixels', (width) => {
        const room = { ...at(Object.values(ROOMS), 0), width };
        const tall = typesetter.find_tall(STEPS, room);
        const notes = STEPS.map((step) => typesetter.fit_step(step, room, tall));
        const high = notes.filter(({ height }) => height > tall);

        expect(high.length).toBeLessThanOrEqual(STEPS.length * 0.05);

        for (const [index, { text }] of notes.entries()) {
            const words = text.lines.map((line) => line.words).join('');
            expect(words).toBe(at(STEPS, index).text);
        }
    });

    test.each(Object.entries(ROOMS))('fits at least 95 percent of texts on %s', (_, room) => {
        for (const size of [16, 19, 22]) {
            for (const width of [room.width - 40, room.width, room.width + 90]) {
                const place = { ...room, size, width };
                const small = { ...place, size: Math.ceil(size * 0.9) };
                const highs = STEPS.map((step) => find_high(typesetter, step, place));
                const share = Math.ceil(0.95 * STEPS.length) - 1;
                const usual = at(highs.toSorted((a, b) => a - b), share);
                const rare = STEPS.filter((__, index) => at(highs, index) > usual);
                const lows = rare.map((step) => find_high(typesetter, step, small));
                const most = Math.max(usual, ...lows);
                const tall = typesetter.find_tall(STEPS, place);
                expect(tall).toBe(most - usual > size * 1.38 ? usual : most);
            }
        }
    });

    test.each([
        ['all pages when one text is slightly longer', 1],
        ['one page only when its text is much longer', 4],
    ])('grows for %s', (_, more) => {
        const room = at(Object.values(ROOMS), 2);
        const sentence = 'One run stores the whole output and every later run compares its own. ';
        const short = { ...at(STEPS, 0), heading: 'Once.', text: sentence.repeat(2).trimEnd() };
        const long = { ...short, text: sentence.repeat(2 + more).trimEnd() };
        const steps = [long, ...Array.from({ length: 40 }, () => short)];
        const tall = typesetter.find_tall(steps, room);
        const usual = typesetter.find_tall([short], room);

        expect(typesetter.fit_step(short, room, tall).height).toBeLessThanOrEqual(tall);
        expect(tall - usual).toBeLessThanOrEqual(room.size * 1.38);
        expect(tall > usual).toBe(more === 1);
        expect(typesetter.fit_step(long, room, tall).height > tall).toBe(more > 1);
    });

    test('puts a word that is wider than the box on its own line', () => {
        const step = {
            ...at(STEPS, 0),
            heading: 'Incomprehensibilities.',
            text: 'So unbelievably long.',
        };

        const room = { ...at(Object.values(ROOMS), 2), width: 90 };
        const { heading, text } = typesetter.fit_step(step, room, 1000);

        expect(heading.lines.map(({ words }) => words)).toEqual(['Incomprehensibilities. ']);
        expect(text.lines.map(({ words }) => words)).toEqual(['So ', 'unbelievably ', 'long.']);
    });

    test('breaks after a sentence if the rest fits into the next line', () => {
        const step = {
            ...at(STEPS, 0),
            heading: 'Once.',
            text: 'One run stores the whole output. Every later run is compared with that copy.',
        };

        const room = at(Object.values(ROOMS), 2);
        const { lines } = typesetter.fit_step(step, { ...room, width: 450 }, 1000).text;

        expect(lines.map(({ words }) => words)).toEqual([
            'One run stores the whole output. ',
            'Every later run is compared with that copy.',
        ]);
    });
});
