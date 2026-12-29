import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { Atlas } from '../engine/atlas';
import { Gpu } from '../engine/gpu';
import { Loader } from '../engine/loader';
import { Queue } from '../engine/queue';
import { LAYERS, name_strip, STRIPS } from '../engine/strips';
import { draw_image, open_graphics, read_page } from './graphics';

const EVERYTHING = Object.freeze(STRIPS.map((_, strip) => strip));

const PARTS = Object.freeze([
    { part: 'color', share: 1, stack: 'colors' },
    { part: 'relief', share: 2, stack: 'reliefs' },
] as const);

const SIZE = Object.freeze({ height: 900, width: 1600 });

function find_clock(): number {
    return 0;
}

async function load_atlas(strips: readonly number[]): Promise<Atlas> {
    assert(strips.length > 0, 'the list of strips is empty');

    const { gl } = open_graphics(SIZE);
    const queue = new Queue({ read_clock: find_clock, wait_for_frame: wait, wait_for_turn: wait });
    const atlas = new Atlas(new Gpu(gl), { loader: new Loader(draw_image), queue });
    await atlas.load(strips);

    return atlas;
}

async function wait(): Promise<void> {
    return Promise.resolve();
}

describe('Atlas', () => {
    test.each(PARTS)('load copies the $part of each strip to its position', async (one) => {
        const { part, share, stack } = one;
        const { handle, levels } = (await load_atlas(EVERYTHING))[stack];
        const lost: string[] = [];
        expect(levels).toBeGreaterThan(1);

        for (const [strip, { layer, tall, top }] of STRIPS.entries()) {
            const name = name_strip(strip)[part];

            for (let level = 0; level < levels; level += 1) {
                const by = share * 2 ** level;
                const page = read_page(handle, layer, level);
                const rows = Array.from({ length: tall / by }, (_, row) => page[top / by + row]);
                const wanted = rows.map((_, row) => ({ level, name, row }));

                if (!Bun.deepEquals(rows, wanted)) lost.push(`${name} at level ${level}`);
            }
        }

        expect(lost).toEqual([]);
    });

    test.each(EVERYTHING)('load fills rows only in the page of strip %d', async (strip) => {
        const { layer, tall } = at(STRIPS, strip);
        const { colors } = await load_atlas([strip]);

        const filled = Array.from({ length: LAYERS }, (_, page) => (
            read_page(colors.handle, page, 0).filter((row) => row !== null).length
        ));

        expect(filled).toEqual(filled.map((_, page) => (page === layer ? tall : 0)));
    });
});
