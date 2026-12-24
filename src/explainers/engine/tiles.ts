import { assert } from '@/utils/assert';
import { POND } from './measures';
import { at } from './vector';
import type { Gpu, Program, Target, Uniforms } from './gpu';
import type { SharedPrograms } from './picture';

const CREST_TOTAL = 16;
const TILE_SIZE = 16;

export const TILE_KINDS = Object.freeze({ full: 0, open: 1, stirred: 2 });

export const TILE_MEASURES = Object.freeze({
    crest_cells: Object.freeze(
        [POND.cells[0] / CREST_TOTAL, POND.cells[1] / CREST_TOTAL] as const,
    ),
    crest_total: CREST_TOTAL,
    tile_size: TILE_SIZE,
});

export class Tiles {
    private readonly crests: readonly Target[];
    private readonly gpu: Gpu;
    private masks: Target | null = null;
    private readonly plain: WebGLVertexArrayObject;
    private readonly programs: SharedPrograms;

    constructor(gpu: Gpu, programs: SharedPrograms, plain: WebGLVertexArrayObject) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(Object.keys(programs).length > 0, 'the tiles have no programs');
        assert(plain !== null, 'the tiles need an empty list of vertices');

        const layer = { format: gpu.gl.RGBA16F, smooth: false };

        this.crests = [CREST_TOTAL, CREST_TOTAL ** 2].map((span) => gpu.create_target(
            Math.ceil(POND.cells[0] / span),
            Math.ceil(POND.cells[1] / span),
            [layer],
        ));

        this.gpu = gpu;
        this.plain = plain;
        this.programs = programs;
    }

    public draw(program: Program, values: Uniforms): void {
        assert(this.masks !== null, 'the tiles have no size yet');
        assert(program.slots.length > 0, 'the tiles have no program');
        assert(Object.keys(values).length > 0, 'the tiles have no values');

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

    public resize(width: number, height: number): void {
        assert(Math.min(width, height) > 0, 'the picture has no size');

        const { gpu } = this;
        const layer = { format: gpu.gl.RGBA32UI, smooth: false };

        if (this.masks) gpu.drop_target(this.masks);

        this.masks = gpu.create_target(
            Math.ceil(width / TILE_SIZE),
            Math.ceil(height / TILE_SIZE),
            [layer, layer],
        );
    }

    public sort(wave: Target, values: Uniforms): void {
        assert(this.masks !== null, 'the tiles have no size yet');
        assert(wave.textures.length > 0, 'the water has no waves');
        assert(Object.keys(values).length > 0, 'the tiles have no values');

        const { crests, gpu, masks, plain, programs } = this;
        const { gl } = gpu;
        let source = wave;
        gl.bindVertexArray(plain);

        for (const crest of crests) {
            gpu.draw_into(crest);
            gpu.use(programs.crest, { u_source: at(source.textures, 0) });
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            source = crest;
        }

        gpu.draw_into(masks);

        gpu.use(programs.sort, {
            ...values,
            u_crest: at(at(crests, 0).textures, 0),
            u_crest_all: at(at(crests, 1).textures, 0),
        });

        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}
