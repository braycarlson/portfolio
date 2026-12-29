import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { POND } from '../measures';
import { TILE_MEASURES, Tiles } from '../tiles';
import { at, type Pair } from '../vector';
import type { Gpu, Program, Target, Uniforms } from '../gpu';
import type { SharedPrograms } from '../picture';

const AXES = Object.freeze([0, 1]);
const PICTURE: Pair = Object.freeze([468, 1012] as const);

interface Span {
    readonly first: number;
    readonly last: number;
}

interface Step {
    readonly from: Pair;
    readonly rim: number;
    readonly size: Pair;
    readonly span: number;
}

class FakeGpu {
    public readonly gl = new Proxy({}, { get: read_name });
    public readonly steps: Step[] = [];

    private readonly held = new Map<WebGLTexture, Pair>();
    private into: Pair = PICTURE;

    public create_target(width: number, height: number, layers: readonly unknown[]): Target {
        assert(Number.isInteger(width), 'the width of the target is not an integer');
        assert(Number.isInteger(height), 'the height of the target is not an integer');
        assert(layers.length > 0, 'the list of layers is empty');

        const textures = layers.map((_, index) => ({ index }));

        for (const texture of textures) this.held.set(texture, [width, height]);

        return { buffer: {}, height, textures, width };
    }

    public draw_into({ height, width }: Target): void {
        assert(Math.min(width, height) > 0, 'the target size is not positive');

        this.into = [width, height];
    }

    public use({ handle }: Program, values: Uniforms): void {
        assert(handle !== null, 'the program is null');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { u_rim: rim, u_source: source, u_span: span } = values;

        if (source === undefined) return;

        const from = this.held.get(source as WebGLTexture);
        assert(from !== undefined, 'the source texture is unknown');
        assert(typeof rim === 'number', 'the uniform u_rim is not a number');
        assert(typeof span === 'number', 'the uniform u_span is not a number');

        this.steps.push({ from, rim, size: this.into, span });
    }
}

function create_nothing(): object {
    return {};
}

function find_needed(share: Span, total: number): Span {
    assert(share.first >= 0, 'the start of the span is negative');
    assert(share.last > share.first, 'the span is empty');
    assert(total > 1, 'the wave texture has fewer than 2 texels');

    const first = Math.floor(share.first * total - 0.5);
    const last = Math.floor(share.last * total - 0.5) + 1;

    return { first: Math.max(0, first), last: Math.min(total - 1, last) };
}

function is_lost(): boolean {
    return false;
}

function look_back(steps: readonly Step[], cell: number, axis: number): Span {
    assert(steps.length > 0, 'the list of steps is empty');
    assert(cell >= 0, 'the cell index is negative');
    assert(AXES.includes(axis), 'the axis is not 0 or 1');

    return [...steps].reverse().reduce(({ first, last }, { from, rim, span }) => ({
        first: Math.max(0, first * span - rim),
        last: Math.min(at(from, axis) - 1, last * span + span - 1 + rim),
    }), { first: cell, last: cell });
}

function read_name(chip: object, name: string | symbol): unknown {
    assert(Object.keys(chip).length === 0, 'the target of the proxy is not empty');
    assert(typeof name === 'string', 'the name is not a string');

    if (name === 'isContextLost') return is_lost;
    return name === name.toUpperCase() ? 1 : create_nothing;
}

function sort_waves(multipass: boolean, share: number): readonly Step[] {
    assert(share > 0, 'the scale of the wave texture is not positive');
    assert(share <= 1, 'the scale of the wave texture is greater than 1');

    const gpu = new FakeGpu();
    const { gl } = gpu;
    const [width, height] = POND.cells;
    const wave = gpu.create_target(width * share, height * share, [{}]);
    const program = { handle: {}, slots: [] };

    const programs = {
        crest: program,
        fxaa: multipass ? program : null,
        sort: program,
    } as unknown as SharedPrograms;

    const tiles = new Tiles(gpu as unknown as Gpu, programs, gl, wave);
    tiles.cover(tiles.create_masks(...PICTURE));
    tiles.sort({ u_time: 0 });

    return gpu.steps;
}

describe.each<[string, boolean, number]>([
    ['a computer', false, 1],
    ['a phone', true, 0.5],
])('Tiles.sort on %s', (_, multipass, share) => {
    const steps = sort_waves(multipass, share);
    const grid = steps.slice(0, -1);
    const { from, size } = at(steps, steps.length - 1);

    test('each cell reads all texels of the waves that overlap it', () => {
        for (const axis of AXES) {
            const cells = at(TILE_MEASURES.crest_cells, axis);
            const total = at(at(grid, 0).from, axis);
            expect(at(from, axis)).toBe(Math.ceil(cells));

            for (let cell = 0; cell < at(from, axis); cell += 1) {
                const seen = look_back(grid, cell, axis);
                const part = { first: cell / cells, last: Math.min(1, (cell + 1) / cells) };
                const needed = find_needed(part, total);

                expect(seen.first).toBeLessThanOrEqual(needed.first);
                expect(seen.last).toBeGreaterThanOrEqual(needed.last);
            }
        }
    });

    test('the last step covers the full wave texture', () => {
        for (const axis of AXES) {
            const seen = look_back(steps, at(size, axis) - 1, axis);

            expect(look_back(steps, 0, axis).first).toBe(0);
            expect(seen.last).toBe(at(at(steps, 0).from, axis) - 1);
        }
    });
});
