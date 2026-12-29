import { afterAll, beforeEach, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { can_hide, hide_unsaid, show_unsaid } from '../unsaid';

const LINES = Object.freeze(['Tests find bugs.', 'Users find', 'the rest.']);
const NAME = 'unsaid';
const WORDS = LINES.join('');

interface FakeRange {
    readonly read: () => string;
}

class FakeHighlight {
    public readonly rests: readonly FakeRange[];

    constructor(...rests: readonly FakeRange[]) {
        assert(rests.length > 0, 'the list of ranges is empty');

        this.rests = rests;
    }

    public read(): string {
        return this.rests.map((rest) => rest.read()).join('');
    }
}

function create_range(): FakeRange {
    const rest = { end: 0, line: '', start: 0 };

    function read(): string {
        assert(rest.end >= rest.start, 'the end is before the start');

        return rest.line.slice(rest.start, rest.end);
    }

    function set_end({ data }: Text, end: number): void {
        assert(data === rest.line, 'the range starts and ends in different lines');
        assert(end <= data.length, 'the end is greater than the line length');

        rest.end = end;
    }

    function set_start({ data }: Text, start: number): void {
        assert(data.length > 0, 'the line is empty');
        assert(start <= data.length, 'the start is greater than the line length');

        rest.line = data;
        rest.start = start;
    }

    const range = { read, 'setEnd': set_end, 'setStart': set_start };
    assert(range.read() === '', 'the new range is not empty');

    return range;
}

function list_lines(): readonly Text[] {
    return LINES.map((data) => ({ data, length: data.length }) as unknown as Text);
}

afterAll(close_browser);

describe('the hidden part of the text', () => {
    const highlights = new Map<string, FakeHighlight>();

    beforeEach(() => {
        highlights.clear();
        vi.stubGlobal('CSS', { highlights });
        vi.stubGlobal('Highlight', FakeHighlight);
        vi.stubGlobal('Range', create_range);
    });

    test('hide_unsaid hides all letters after the given number', () => {
        for (let letters = 0; letters <= WORDS.length; letters += 1) {
            hide_unsaid(list_lines(), letters);
            expect(highlights.get(NAME)?.read() ?? '').toBe(WORDS.slice(letters));
        }
    });

    test('has no empty range because Safari hides the complete line for it', () => {
        for (let letters = 0; letters < WORDS.length; letters += 1) {
            hide_unsaid(list_lines(), letters);
            const { rests } = highlights.get(NAME) ?? { rests: [] };
            expect(rests.length).toBeGreaterThan(0);
            expect(rests.every((rest) => rest.read().length > 0)).toBe(true);
        }
    });

    test('the highlight is removed after the last letter', () => {
        hide_unsaid(list_lines(), 1);
        expect(highlights.has(NAME)).toBe(true);

        hide_unsaid(list_lines(), WORDS.length);
        expect(highlights.has(NAME)).toBe(false);
    });

    test('show_unsaid removes the highlight', () => {
        hide_unsaid(list_lines(), 0);
        show_unsaid();
        expect(highlights.has(NAME)).toBe(false);
    });

    test('can_hide returns false without CSS.highlights', () => {
        expect(can_hide()).toBe(true);

        vi.stubGlobal('CSS', {});
        expect(can_hide()).toBe(false);

        show_unsaid();
        expect(highlights.size).toBe(0);
    });
});
