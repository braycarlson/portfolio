import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/utils/assert';
import { create_gpu } from './fakes';

const LEVELS = 8;
const SHADERS = join(import.meta.dir, '../engine/shaders');
const SHADOWS = 'uniform highp sampler2DShadow ';
const SIDES = Object.freeze([1, 2, 3, 40, 80, 127, 128, 129, 160, 640, 1280]);

function ask_levels(height: number, width: number): readonly number[] {
    assert(height > 0, 'a target has at least one pixel');
    assert(width > 0, 'a target has at least one pixel');

    const asked: number[] = [];

    function store_texture(kind: number, levels: number): void {
        assert(kind > 0, 'a texture is of some kind');
        assert(Number.isInteger(levels), 'levels are counted');

        asked.push(levels);
    }

    create_gpu({ 'texStorage2D': store_texture }).create_target({ height, width }, LEVELS);
    assert(asked.length === 1, 'a target has one texture');

    return asked;
}

function count_halves(side: number): number {
    assert(side > 0, 'a side has at least one pixel');

    let count = 1;

    for (let left = side; left > 1; left = Math.floor(left / 2)) {
        assert(count < 32, 'a side is halved without end');

        count += 1;
    }

    assert(count > 0, 'a picture is its own first level');

    return count;
}

function read_shaders(): readonly (readonly [string, string])[] {
    return readdirSync(SHADERS).map((name) => (
        [name, readFileSync(join(SHADERS, name), 'utf8')] as const
    ));
}

function read_shadows(): readonly string[] {
    const lines = read_shaders().flatMap(([, source]) => source.split('\n'));
    const names = lines.filter((line) => line.startsWith(SHADOWS)).map((line) => (
        line.slice(SHADOWS.length, line.indexOf(';'))
    ));

    return [...new Set(names)];
}

describe('a target with smaller copies', () => {
    test.each(SIDES.map((side) => [side]))('has as many as %i pixels can be halved', (side) => {
        const most = Math.min(LEVELS, count_halves(side));

        expect(ask_levels(1, side)).toEqual([most]);
        expect(ask_levels(side, 1)).toEqual([most]);
    });
});

describe('the shadows of the lamp', () => {
    test('are read by a graphics program', () => {
        expect(read_shadows()).toEqual(['u_shade']);
    });

    test('are read without a level, which Direct3D refuses in a vertex program', () => {
        const refused: string[] = [];
        let reads = 0;

        for (const [file, source] of read_shaders()) {
            for (const name of read_shadows()) {
                for (const before of source.split(`(${name},`).slice(0, -1)) {
                    reads += 1;

                    if (!before.endsWith('texture')) refused.push(file);
                }
            }
        }

        expect(reads).toBeGreaterThan(0);
        expect(refused).toEqual([]);
    });
});
