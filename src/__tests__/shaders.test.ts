import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';

const CALL = 'smoothstep(';
const EDGES_LEAST = 50;
const HOME = join(import.meta.dir, '..');
const SHADER = '.glsl';

const SHADERS = Object.freeze(
    readdirSync(HOME, { recursive: true }).map(String).filter(is_shader).sort(),
);

type Edges = readonly [number, number];

function is_shader(name: string): boolean {
    assert(name.length > 0, 'a file has a name');

    return name.endsWith(SHADER);
}

function read_edges(name: string): readonly Edges[] {
    assert(is_shader(name), 'only a shader has steps');

    const calls = readFileSync(join(HOME, name), 'utf8').split(CALL).slice(1);

    const edges = calls.map((call): Edges => {
        const [low = Number.NaN, high = Number.NaN] = call.split(',', 2).map(Number);

        return [low, high];
    });

    return edges.filter((pair) => pair.every(Number.isFinite));
}

describe('the smooth steps of the shaders', () => {
    test('are found', () => {
        expect(SHADERS.flatMap(read_edges).length).toBeGreaterThan(EDGES_LEAST);
    });

    test.each(SHADERS)('rise in %s, as a falling one has no defined result', (name) => {
        const falling = read_edges(name).filter(([low, high]) => low >= high);

        expect(falling).toEqual([]);
    });
});
