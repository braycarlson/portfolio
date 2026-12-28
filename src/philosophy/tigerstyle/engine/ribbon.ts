import { assert } from '@/assert';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';
import { Trail } from './trail';
import type { Gpu, Program, Texture, Uniforms } from './gpu';
import type { Puff } from './smoke';

const BANDS = 16;
const BREATH_LEAST = 0.01;
const COLUMNS = 128;
const CORNERS = 6;
const LIFE = 10;
const PUFFS_MAX = 4;
const ROWS = 400;
const WIDTH = COLUMNS / BANDS;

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

export function create_band(): Uint16Array {
    const corners = new Uint16Array(WIDTH * (ROWS - 3) * CORNERS);
    let next = 0;

    for (let age = 0; age < ROWS - 3; age += 1) {
        for (let column = 0; column < WIDTH; column += 1) {
            const a = age * (WIDTH + 1) + column;
            const b = a + WIDTH + 1;

            for (const corner of [a, a + 1, b, a + 1, b + 1, b]) {
                corners[next] = corner;
                next += 1;
            }
        }
    }

    assert(next === corners.length, 'the band has a hole');

    return corners;
}

function read_births(puffs: readonly Puff[], time: number): readonly number[] {
    assert(puffs.length <= PUFFS_MAX, 'one frame has too many puffs');
    assert(Number.isFinite(time), 'the time is not a number');

    const births = puffs.flatMap((puff) => [...puff.source.from, time - puff.time]);

    return [...births, ...Array.from({ length: PUFFS_MAX * 4 - births.length }, () => 0)];
}

export class Ribbon {
    private readonly array: WebGLVertexArrayObject;
    private readonly drift: Program;
    private readonly flow: Texture;
    private readonly gpu: Gpu;
    private readonly look: RibbonLook;
    private readonly trail = new Trail(ROWS, LIFE);
    private back: Sheet;
    private front: Sheet;
    private size = 1;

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
        this.array = this.create_array();
    }

    public get alive(): boolean {
        return this.trail.read_ages() !== null;
    }

    public advance(puffs: readonly Puff[], stir: Stir): void {
        assert(puffs.length > 0, 'smoke only moves forward');
        assert(stir.strength >= 0, 'a stir is never negative');

        const { source, time } = at(puffs, puffs.length - 1);
        const { breath, push, size = 1 } = source;
        const fresh = this.age(puffs);
        const rows = this.trail.read_rows();
        assert(breath >= 0, 'nobody breathes less than nothing');
        assert(is_vector(source.from, push), 'the smoke comes from somewhere');
        this.size = size;

        if (rows.length === 0) return;

        const { gl } = this.gpu;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.back.buffer);
        gl.viewport(0, 0, COLUMNS, ROWS);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);

        this.gpu.use(this.drift, {
            u_breath: breath,
            u_flow: this.flow,
            u_fresh: fresh.length,
            u_places: this.front.image,
            u_puffs: read_births(fresh, time),
            u_push: push,
            u_ring: this.look.ring,
            u_row: this.trail.newest,
            u_scale: size,
            u_step: puffs.reduce((sum, { spent }) => sum + spent, 0),
            u_stir: [...stir.place, stir.strength],
            u_stir_way: stir.way,
            u_time: time,
        });

        gl.enable(gl.SCISSOR_TEST);

        for (const { count, first } of rows) {
            gl.scissor(0, first, COLUMNS, count);
            this.gpu.draw_pane();
        }

        gl.disable(gl.SCISSOR_TEST);
        [this.back, this.front] = [this.front, this.back];
    }

    public clear(): void {
        const { gl } = this.gpu;
        this.trail.clear();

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

        const ages = this.trail.read_ages();

        if (!ages) return;

        const { gl } = this.gpu;
        const row = WIDTH * CORNERS;
        const count = Math.min(ages.count - 1, ROWS - 3 - ages.first) * row;

        if (count <= 0) return;

        this.gpu.use(program, {
            ...values,
            u_body: this.look.body,
            u_dense: this.look.dense,
            u_life: LIFE,
            u_places: this.front.image,
            u_row: this.trail.newest,
            u_scale: this.size,
        });
        gl.bindVertexArray(this.array);
        gl.drawElementsInstanced(
            gl.TRIANGLES,
            count,
            gl.UNSIGNED_SHORT,
            ages.first * row * Uint16Array.BYTES_PER_ELEMENT,
            BANDS,
        );
    }

    private age(puffs: readonly Puff[]): readonly Puff[] {
        assert(puffs.length <= PUFFS_MAX, 'one frame has too many puffs');

        const fresh: Puff[] = [];

        for (const puff of puffs) {
            if (!this.trail.advance(puff.spent, puff.source.breath > BREATH_LEAST)) fresh.pop();

            fresh.push(puff);
        }

        assert(fresh.length > 0, 'a puff is lost');

        return fresh.reverse();
    }

    private create_array(): WebGLVertexArrayObject {
        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, create_band(), gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        return array;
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
}
