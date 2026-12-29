import { assert } from '@/assert';
import { POND } from './measures';
import { at } from './vector';
import type { Gpu, Program, Target, Uniforms } from './gpu';
import type { SharedPrograms } from './picture';

const CREST_SPANS = Object.freeze([16, 16]);
const CREST_SPANS_MULTIPASS = Object.freeze([2, 4, 4]);
const CREST_TOTAL = 16;
const TILE_SIZE = 16;

export const TILE_KINDS = Object.freeze({
    bare: 4,
    edged: 8,
    full: 0,
    glossy: 7,
    mirrored: 5,
    near: 3,
    open: 1,
    stirred: 2,
    sunken: 6,
});

export const TILE_MEASURES = Object.freeze({
    crest_cells: Object.freeze(
        [POND.cells[0] / CREST_TOTAL, POND.cells[1] / CREST_TOTAL] as const,
    ),
    tile_size: TILE_SIZE,
});

interface Crest {
    readonly span: number;
    readonly target: Target;
}

export class Tiles {
    private readonly crests: readonly Crest[];
    private readonly gpu: Gpu;
    private masks: Target | null = null;
    private readonly plain: WebGLVertexArrayObject;
    private readonly programs: SharedPrograms;
    private readonly wave: Target;

    constructor(gpu: Gpu, programs: SharedPrograms, plain: WebGLVertexArrayObject, wave: Target) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(Object.keys(programs).length > 0, 'the tiles have no programs');
        assert(plain !== null, 'the vertex array is null');
        assert(wave.textures.length > 0, 'the wave target has no textures');

        this.gpu = gpu;
        this.plain = plain;
        this.programs = programs;
        this.wave = wave;
        this.crests = this.create_crests();
    }

    private create_crests(): readonly Crest[] {
        const { gpu, programs, wave } = this;
        const layer = { format: gpu.gl.RGBA16F, smooth: false };
        const spans = programs.fxaa ? CREST_SPANS_MULTIPASS : CREST_SPANS;
        let { height, width } = wave;
        assert(Math.min(height, width) > 0, 'the size of the wave target is not positive');

        const crests = spans.map((span) => {
            height = Math.ceil(height / span);
            width = Math.ceil(width / span);

            return { span, target: gpu.create_target(width, height, [layer]) };
        });

        const { width: columns } = at(crests, crests.length - 2).target;
        assert(columns === TILE_MEASURES.crest_cells[0], 'the crest column count is incorrect');

        return crests;
    }

    public cover(masks: Target): void {
        assert(masks.textures.length === 2, 'the mask target does not have 2 textures');

        this.masks = masks;
    }

    public create_masks(width: number, height: number): Target {
        assert(Math.min(width, height) > 0, 'the picture size is not positive');

        const { gpu } = this;
        const layer = { format: gpu.gl.RGBA32UI, smooth: false };

        return gpu.create_target(
            Math.ceil(width / TILE_SIZE),
            Math.ceil(height / TILE_SIZE),
            [layer, layer],
        );
    }

    public draw(program: Program, values: Uniforms): void {
        assert(this.masks !== null, 'the mask target is null');
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { gpu, masks } = this;
        const { gl } = gpu;

        gpu.use(program, {
            ...values,
            u_above: at(masks.textures, 0),
            u_below: at(masks.textures, 1),
        });

        gl.viewport(0, 0, masks.width * TILE_SIZE, masks.height * TILE_SIZE);
        gl.bindVertexArray(this.plain);
        gl.drawArrays(gl.POINTS, 0, masks.width * masks.height);
    }

    public sort(values: Uniforms): void {
        assert(this.masks !== null, 'the mask target is null');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { crests, gpu, masks, plain, programs, wave } = this;
        const { gl } = gpu;
        let source = wave;
        gl.bindVertexArray(plain);

        for (const { span, target } of crests) {
            gpu.draw_into(target);

            gpu.use(programs.crest, {
                u_rim: source === wave ? 1 : 0,
                u_source: at(source.textures, 0),
                u_span: span,
            });

            gl.drawArrays(gl.TRIANGLES, 0, 3);
            source = target;
        }

        gpu.draw_into(masks);

        gpu.use(programs.sort, {
            ...values,
            u_crest: at(at(crests, crests.length - 2).target.textures, 0),
            u_crest_all: at(source.textures, 0),
        });

        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}
