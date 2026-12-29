import { describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { SHEETS } from '../engine/sheets';
import { find_need, LAYERS, list_files, name_strip, STRIPS } from '../engine/strips';

const ENDING = '.webp';
const FOLDER = path.join(import.meta.dir, '../sheets');
const FILES = Object.freeze(readdirSync(FOLDER).filter((name) => name.endsWith(ENDING)));
const PAGE = 1024;
const STEP = 8;

const FRAMES = Object.freeze(Object.values(SHEETS).flatMap(({ frames }) => frames));
const ROWS = Object.freeze(STRIPS.map((strip, index) => ({ index, ...strip })));

async function read_size(name: string): Promise<readonly [number, number]> {
    assert(name.length > 0, 'the picture name is empty');

    const image = new Bun.Image(await Bun.file(path.join(FOLDER, `${name}${ENDING}`)).bytes());
    const { height, width } = await image.metadata();
    assert(height > 0, 'the picture height is not positive');

    return [width, height];
}

describe('the strips', () => {
    test('the sheets folder contains exactly the needed pictures', () => {
        const known = STRIPS.flatMap((_, strip) => Object.values(name_strip(strip)));
        const needed = PAGES.flatMap(({ id }) => list_files(find_need(id)));
        const found = FILES.map((name) => name.slice(0, -ENDING.length));
        expect(found.toSorted()).toEqual([...new Set([...known, ...needed])].toSorted());
    });

    test.each(ROWS)('the files of strip $index have the correct size', async ({ index, tall }) => {
        const { color, relief } = name_strip(index);
        const sizes = await Promise.all([read_size(color), read_size(relief)]);
        expect(sizes).toEqual([[PAGE, tall], [PAGE / 2, tall / 2]]);
    });

    test('are inside their pages and do not overlap', () => {
        const rows = new Set<number>();
        const total = STRIPS.reduce((sum, { tall }) => sum + tall, 0);

        for (const { layer, tall, top } of STRIPS) {
            expect(layer).toBeLessThan(LAYERS);
            expect(top % STEP).toBe(0);
            expect(tall % STEP).toBe(0);
            expect(top + tall).toBeLessThanOrEqual(PAGE);

            for (let row = top; row < top + tall; row += 1) rows.add(layer * PAGE + row);
        }

        expect(rows.size).toBe(total);
    });

    test('contain each frame completely', () => {
        for (const { cell: [x, y, wide, high], page, strip } of FRAMES) {
            const { layer, tall, top } = at(STRIPS, strip);
            expect(page).toBe(layer);
            expect(Math.min(x, y - top)).toBeGreaterThanOrEqual(0);
            expect(x + wide).toBeLessThanOrEqual(PAGE);
            expect(y + high).toBeLessThanOrEqual(top + tall);
        }
    });
});

describe('the files of a scene', () => {
    test('are defined for each page and have no duplicates', () => {
        for (const { id } of PAGES) {
            const files = list_files(find_need(id));
            expect(new Set(files).size).toBe(files.length);
        }
    });

    test('the strips of the first page have fewer than 3072 rows', () => {
        const { strips } = find_need(at(PAGES, 0).id);
        const rows = strips.reduce((sum, strip) => sum + at(STRIPS, strip).tall, 0);
        expect(rows).toBeLessThan(3 * PAGE);
    });

    test('find_need throws for an unknown scene', () => {
        expect(() => find_need('nowhere')).toThrow('nowhere');
    });
});
