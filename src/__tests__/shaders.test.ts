import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';

const CALL = 'smoothstep(';
const EDGES_LEAST = 50;
const EXACT = Object.freeze(['== ', '!= ']);
const HOME = join(import.meta.dir, '..');
const SHADER = '.glsl';
const STRUCT = 'struct ';

const SHADERS = Object.freeze(
    readdirSync(HOME, { recursive: true }).map(String).filter(is_shader).sort(),
);

type Edges = readonly [number, number];

function is_decimal(word: string): boolean {
    assert(!word.includes(' '), 'a word holds no space');

    return word.includes('.') ? Number.isFinite(Number.parseFloat(word)) : false;
}

function is_shader(name: string): boolean {
    assert(name.length > 0, 'a file has a name');

    return name.endsWith(SHADER);
}

function read_edges(name: string): readonly Edges[] {
    assert(is_shader(name), 'only a shader has steps');

    const calls = read_shader(name).split(CALL).slice(1);

    const edges = calls.map((call): Edges => {
        const [low = Number.NaN, high = Number.NaN] = call.split(',', 2).map(Number);

        return [low, high];
    });

    return edges.filter((pair) => pair.every(Number.isFinite));
}

function read_exact(name: string): readonly string[] {
    assert(is_shader(name), 'only a shader compares values');

    const source = read_shader(name);
    const rests = EXACT.flatMap((sign) => source.split(sign).slice(1));

    return rests.map((rest) => rest.split(' ', 1).join('')).filter(is_decimal);
}

function read_shader(name: string): string {
    assert(is_shader(name), 'only a shader is read');

    const source = readFileSync(join(HOME, name), 'utf8');
    assert(source.length > 0, 'the shader is empty');

    return source;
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

describe('the values of the shaders', () => {
    test.each(SHADERS)('are in no struct in %s, as Adreno chips keep 16 bits of each', (name) => {
        expect(read_shader(name)).not.toContain(STRUCT);
    });

    test.each(SHADERS)('never have to equal a decimal in %s, as Adreno chips miss it', (name) => {
        expect(read_exact(name)).toEqual([]);
    });
});
