import { is_vector, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Gpu, Program, Texture, Uniforms } from './gpu';

const COLUMNS = 256;
const LIFE = 10;
const ROWS = 900;
const STEP_LEAST = 1 / 96;

export interface RibbonLook {
    readonly body: number;
    readonly dense: number;
    readonly ring: number;
}

export interface Source {
    readonly breath: number;
    readonly from: Vector;
    readonly push: Vector;
    readonly size?: number;
}

export interface Stir {
    readonly place: Vector;
    readonly strength: number;
    readonly way: Vector;
}

interface Sheet {
    readonly buffer: WebGLFramebuffer;
    readonly image: Texture;
}

export class Ribbon {
    private readonly array: WebGLVertexArrayObject;
    private readonly count: number;
    private readonly drift: Program;
    private readonly flow: Texture;
    private readonly gpu: Gpu;
    private readonly look: RibbonLook;
    private back: Sheet;
    private front: Sheet;
    private row = 0;
    private size = 1;
    private waited = 0;

    constructor(gpu: Gpu, drift: Program, flow: Texture, look: RibbonLook) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(drift.slots.length > 0, 'the smoke drifts');
        assert(flow.handle !== null, 'the smoke needs a wind');
        assert(look.dense > 0, 'the smoke is too thin to see');

        this.drift = drift;
        this.flow = flow;
        this.gpu = gpu;
        this.look = look;
        this.back = this.create_sheet();
        this.front = this.create_sheet();
        this.array = gpu.gl.createVertexArray();
        this.count = this.fill_index();
    }

    public advance(step: number, time: number, source: Source, stir: Stir): void {
        assert(step > 0, 'smoke only moves forward');
        assert(Number.isFinite(time), 'the time is not a number');
        assert(source.breath >= 0, 'nobody breathes less than nothing');
        assert(is_vector(source.from, source.push), 'the smoke comes from somewhere');
        assert(stir.strength >= 0, 'a stir is never negative');

        const { gl } = this.gpu;
        const { breath, from, push, size = 1 } = source;
        this.size = size;
        this.waited += step;

        if (this.waited >= STEP_LEAST) {
            this.row = (this.row + 1) % ROWS;
            this.waited = 0;
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.back.buffer);
        gl.viewport(0, 0, COLUMNS, ROWS);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);

        this.gpu.use(this.drift, {
            u_breath: breath,
            u_flow: this.flow,
            u_from: from,
            u_places: this.front.image,
            u_push: push,
            u_ring: this.look.ring,
            u_row: this.row,
            u_scale: size,
            u_step: step,
            u_stir: [...stir.place, stir.strength],
            u_stir_way: stir.way,
            u_time: time,
        });
        this.gpu.draw_pane();
        [this.back, this.front] = [this.front, this.back];
    }

    public clear(): void {
        const { gl } = this.gpu;

        for (const { buffer } of [this.back, this.front]) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            gl.clearColor(0, 0, 0, -1);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    public draw(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert('u_view' in values, 'smoke is drawn from a view');

        const { gl } = this.gpu;

        this.gpu.use(program, {
            ...values,
            u_body: this.look.body,
            u_dense: this.look.dense,
            u_life: LIFE,
            u_places: this.front.image,
            u_row: this.row,
            u_scale: this.size,
        });
        gl.bindVertexArray(this.array);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    }

    private create_sheet(): Sheet {
        const { gl } = this.gpu;
        const image = this.gpu.create_table({ height: ROWS, width: COLUMNS });
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            image.handle,
            0,
        );
        gl.clearColor(0, 0, 0, -1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        return { buffer, image };
    }

    private fill_index(): number {
        const { gl } = this.gpu;
        const corners = new Uint32Array(COLUMNS * (ROWS - 3) * 6);

        for (let age = 0; age < ROWS - 3; age += 1) {
            for (let column = 0; column < COLUMNS; column += 1) {
                const a = age * (COLUMNS + 1) + column;
                const b = a + COLUMNS + 1;
                corners.set([a, a + 1, b, a + 1, b + 1, b], (age * COLUMNS + column) * 6);
            }
        }

        gl.bindVertexArray(this.array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        return corners.length;
    }
}
