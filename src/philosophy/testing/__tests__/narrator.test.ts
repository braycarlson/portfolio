import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { LIDS, MOUTHS, type Lids, type Mouth } from '../speech';
import { read_page } from './pages';

const ALPHA = 3;
const COLOURS = Object.freeze([0, 1, 2]);
const DARK_MOST = 130;
const EYES = Object.freeze({ high: 28, left: 38, low: 45, right: 73 });
const JAW = Object.freeze({ high: 49, left: 33, low: 78, right: 75 });
const OPEN = Object.freeze(['open', 'round', 'small'] as const);
const SHEET = path.join(import.meta.dir, '../narrator/portrait.webp');
const TALL = 140;
const TEETH = Object.freeze({ high: 55, left: 50, low: 62, right: 68 });
const WHITE_LEAST = 200;
const WIDE = 100;

type Zone = typeof EYES;

const pages = await Promise.all([...COLOURS, ALPHA].map((channel) => read_page(SHEET, channel)));

function find_spots({ high, left, low, right }: Zone): readonly Pair[] {
    assert(left <= right, 'the left edge is greater than the right edge');
    assert(high <= low, 'the top edge is below the bottom edge');

    const [tall, wide] = [low - high + 1, right - left + 1];

    return Array.from({ length: tall * wide }, (_, index) => (
        [left + index % wide, high + Math.floor(index / wide)] as const
    ));
}

function find_teeth(mouth: Mouth): readonly Pair[] {
    assert(MOUTHS.includes(mouth), 'the mouth shape is unknown');

    return find_spots(TEETH).filter((spot) => (
        Math.min(...COLOURS.map((channel) => read(mouth, 'open', spot, channel))) >= WHITE_LEAST
    ));
}

function is_inside({ high, left, low, right }: Zone, [x, y]: Pair): boolean {
    assert(left <= right, 'the left edge is greater than the right edge');
    assert(high <= low, 'the top edge is below the bottom edge');
    assert(Number.isInteger(x), 'the x coordinate is not an integer');
    assert(Number.isInteger(y), 'the y coordinate is not an integer');

    return x >= left && x <= right && y >= high && y <= low;
}

function read(mouth: Mouth, lids: Lids, [x, y]: Pair, channel: number): number {
    assert(MOUTHS.includes(mouth), 'the mouth shape is unknown');
    assert(LIDS.includes(lids), 'the eyelid position is unknown');
    assert(channel < pages.length, 'the channel index is out of range');
    assert(x < WIDE, 'the x coordinate is outside the portrait');
    assert(y < TALL, 'the y coordinate is outside the portrait');

    const { shares, wide } = at(pages, channel);
    const [column, row] = [MOUTHS.indexOf(mouth) * WIDE + x, LIDS.indexOf(lids) * TALL + y];

    return at(shares, row * wide + column);
}

describe('the portrait of the narrator', () => {
    const all = find_spots({ high: 0, left: 0, low: TALL - 1, right: WIDE - 1 });

    test('has a cell for each combination of mouth and eyelids', () => {
        const { tall, wide } = at(pages, ALPHA);

        expect([wide, tall]).toEqual([MOUTHS.length * WIDE, LIDS.length * TALL]);
    });

    test('has only fully opaque and fully transparent pixels', () => {
        expect([...new Set(at(pages, ALPHA).shares)].sort()).toEqual([0, 255]);
    });

    test.each(MOUTHS.flatMap((mouth) => LIDS.map((lids) => [mouth, lids] as const)))(
        'only the pixels of the eyes and the jaw change for %s and %s',
        (mouth, lids) => {
            const moved = all.filter((spot) => [...COLOURS, ALPHA].some((channel) => (
                read(mouth, lids, spot, channel) !== read('calm', 'open', spot, channel)
            )));

            const strange = moved.filter((spot) => {
                if (is_inside(EYES, spot)) return lids === 'open';
                return !is_inside(JAW, spot) || mouth === 'calm';
            });

            expect(strange).toEqual([]);
            expect(moved.length > 0).toBe(mouth !== 'calm' || lids !== 'open');
        },
    );
});

describe('the teeth of the narrator', () => {
    test.each(OPEN)('are visible when the mouth is %s', (mouth) => {
        expect(find_teeth(mouth).length).toBeGreaterThanOrEqual(5);
    });

    test.each(MOUTHS.filter((mouth) => !OPEN.some((open) => open === mouth)))(
        'are hidden when the mouth is %s',
        (mouth) => {
            expect(find_teeth(mouth)).toEqual([]);
        },
    );

    test.each(OPEN)('have dark pixels at both ends when the mouth is %s', (mouth) => {
        const teeth = find_teeth(mouth);
        const rows = [...new Set(teeth.map(([, y]) => y))];

        for (const row of rows) {
            const columns = teeth.filter(([, y]) => y === row).map(([x]) => x);
            const ends = [Math.min(...columns) - 2, Math.max(...columns) + 2];

            const light = ends.map((x) => (
                Math.max(...COLOURS.map((channel) => read(mouth, 'open', [x, row], channel)))
            ));

            expect(columns.length).toBe(Math.max(...columns) - Math.min(...columns) + 1);
            expect(Math.max(...light)).toBeLessThanOrEqual(DARK_MOST);
        }
    });

    test('start at the same row for all open mouths', () => {
        const highest = OPEN.map((mouth) => Math.min(...find_teeth(mouth).map(([, y]) => y)));

        expect(new Set(highest).size).toBe(1);
    });
});
