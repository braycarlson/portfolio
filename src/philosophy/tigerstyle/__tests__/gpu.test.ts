import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import { create_gpu } from './fakes';
import { FakeGraphics } from './graphics';
import type { Gpu, Program, Texture, Uniforms, UniformValue } from '../engine/gpu';

const HEADER = '#version 300 es\n';
const LEVELS = 8;
const SHADERS = join(import.meta.dir, '../engine/shaders');
const SHADOWS = 'uniform highp sampler2DShadow ';
const SIDES = Object.freeze([1, 2, 3, 40, 80, 127, 128, 129, 160, 640, 1280]);
const TURNS = 3000;

type Pick = <Value>(values: readonly Value[]) => Value;
type Values = ReturnType<FakeGraphics['read']>;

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

function create_pick(seed: number): Pick {
    assert(Number.isInteger(seed), 'the seed is not a whole number');

    const random = create_random(seed);

    function pick<Value>(values: readonly Value[]): Value {
        assert(values.length > 0, 'there is nothing to pick from');

        return at(values, Math.floor(random() * values.length));
    }

    return pick;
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

function find_wrong(read: Values, given: Uniforms): readonly string[] {
    assert(read.size > 0, 'the program reads nothing');
    assert(Object.keys(given).length > 0, 'the program was given nothing');

    return [...read].filter(([name, value]) => {
        const found = Array.isArray(value) ? value.join() : value;

        return found !== read_given(given[name]);
    }).map(([name]) => name);
}

function link(gpu: Gpu, ...uniforms: readonly string[]): Program {
    assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
    assert(uniforms.length > 0, 'a program has uniforms');

    const lines = uniforms.map((uniform) => `uniform ${uniform};\n`).join('');

    return gpu.finish(gpu.link({ fragment: HEADER + lines, vertex: HEADER }));
}

function read_given(value: UniformValue | undefined): object | string {
    assert(value !== undefined, 'the program was given too little');

    if (typeof value === 'number') return String(Math.fround(value));
    if ('handle' in value) return value.handle;

    return Array.from(value, Math.fround).join();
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

describe('a program', () => {
    test('reads exactly what it was given last, whatever happened in between', () => {
        const graphics = new FakeGraphics();
        const gpu = graphics.open();
        const { gl } = gpu;
        const pick = create_pick(91);
        const tables = [1, 2, 3].map((width) => gpu.create_table({ height: 1, width }));
        const reader = gpu.create_reader(true);
        const shade: Texture = { handle: gl.createTexture(), kind: gl.TEXTURE_2D, reader };

        const airs = [1, 2].map((): Texture => (
            { handle: gl.createTexture(), kind: gl.TEXTURE_3D, reader: null }
        ));

        const programs = [
            link(gpu, 'sampler2D u_one', 'highp sampler2DShadow u_shade', 'vec4 u_spots[2]'),
            link(gpu, 'highp sampler2DShadow u_shade', 'float u_power', 'sampler2D u_two'),
            link(gpu, 'highp sampler3D u_air', 'sampler2D u_one', 'vec3 u_way', 'int u_count'),
        ];

        const wrong: string[] = [];

        for (let turn = 0; turn < TURNS; turn += 1) {
            const program = pick(programs);

            const given: Uniforms = {
                u_air: pick(airs),
                u_count: pick([0, 1, 2]),
                u_one: pick(tables),
                u_power: pick([0, 0.1, 7]),
                u_shade: shade,
                u_spots: pick([[1, 2, 3, 4, 5, 6, 7, 8], [1, 2, 3, 4, 5, 6, 7, 9]]),
                u_two: pick(tables),
                u_way: pick([[0, 1, 0], [0, 0.3, 0], [1, 1, 0]]),
            };

            gpu.use(program, given);
            wrong.push(...find_wrong(graphics.read(), given));

            if (turn % 100 === 0) link(gpu, 'float u_late');
            if (turn % 3 > 0) continue;

            gpu.fill_table(pick(tables), { height: 1, width: 1 }, Float32Array.of(1, 2, 3, turn));
        }

        expect(wrong).toEqual([]);
    });

    test('is never started without a value for each of its uniforms', () => {
        const gpu = new FakeGraphics().open();
        const program = link(gpu, 'float u_power', 'vec3 u_way');

        expect(() => { gpu.use(program, { u_power: 1 }); }).toThrow('u_way has no value');
        expect(() => { gpu.use(program, { u_power: 1, u_way: [0, NaN, 0] }); }).toThrow('u_way');
    });
});

describe('an image that is drawn over', () => {
    test('is lost until all of it is covered', () => {
        const gpu = new FakeGraphics().open();
        const target = gpu.create_target({ height: 9, width: 16 });
        const copy = gpu.create_target({ height: 9, width: 16 });
        const [plain, reads] = [link(gpu, 'float u_power'), link(gpu, 'sampler2D u_picture')];

        function read(): void {
            gpu.draw_into(copy);
            gpu.use(reads, { u_picture: target.image });
            gpu.draw_pane();
        }

        gpu.draw_over(target);

        expect(read).toThrow('thrown away');

        gpu.draw_over(target);
        gpu.use(plain, { u_power: 1 });
        gpu.draw_pane();

        expect(read).not.toThrow();
    });
});

describe('the corners of several shapes', () => {
    test.each([
        ['short', [Uint16Array.of(0, 1, 2), Uint16Array.of(5, 4, 3, 2, 1, 0), new Uint16Array()]],
        ['long', [Uint32Array.of(9, 70_000, 1), new Uint32Array(), Uint32Array.of(6, 7, 8)]],
    ])('are found again in the one buffer that holds them, as %s numbers', (_, shapes) => {
        const lists: (Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>)[] = shapes;
        const stored: Uint8Array[] = [];

        function create(kind: number, size: number): void {
            assert(kind > 0, 'a buffer has a kind');
            assert(size > 0, 'the buffer is empty');

            stored.push(new Uint8Array(size));
        }

        function store(kind: number, first: number, list: Uint16Array | Uint32Array): void {
            assert(first >= 0, 'the bytes are counted from zero');
            assert(kind > 0, 'a buffer has a kind');
            assert(list.byteOffset === 0, 'the list is part of another one');

            at(stored, 0).set(new Uint8Array(list.buffer), first);
        }

        const gpu = create_gpu({ 'bufferData': create, 'bufferSubData': store });
        const spans = gpu.fill_corners(lists);
        const bytes = at(stored, 0);

        const found = spans.map(({ count, first }, index) => {
            const list = at(lists, index).slice();
            const last = first + count * list.BYTES_PER_ELEMENT;
            new Uint8Array(list.fill(0).buffer).set(bytes.subarray(first, last));

            return list;
        });

        expect(found).toEqual(lists);
        expect(spans.map(({ count }) => count)).toEqual(lists.map(({ length }) => length));
        expect(stored).toHaveLength(1);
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
