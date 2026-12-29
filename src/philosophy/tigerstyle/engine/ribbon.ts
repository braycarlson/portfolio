import { assert } from '@/assert';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';
import { Trail, type Span } from './trail';
import type { Gpu, Program, TargetSize, Texture, Uniforms } from './gpu';
import type { Puff } from './smoke';

const BANDS = 16;
const BREATH_LEAST = 0.01;
const COLUMNS = 128;
const CORNERS = 6;
const LIFE = 10;
const PUFFS_MAX = 4;
const ROWS = 400;
const WAIT = 1 / 36;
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

export function create_band(rows: number): Uint16Array {
    assert(Number.isInteger(rows), 'the number of rows is not an integer');
    assert(rows > 3, 'the band has fewer than 4 rows');

    const corners = new Uint16Array(WIDTH * (rows - 3) * CORNERS);
    let next = 0;

    for (let age = 0; age < rows - 3; age += 1) {
        for (let column = 0; column < WIDTH; column += 1) {
            const a = age * (WIDTH + 1) + column;
            const b = a + WIDTH + 1;

            for (const corner of [a, a + 1, b, a + 1, b + 1, b]) {
                corners[next] = corner;
                next += 1;
            }
        }
    }

    assert(next === corners.length, 'the number of written indices is incorrect');

    return corners;
}

function read_births(puffs: readonly Puff[], time: number): readonly number[] {
    assert(puffs.length <= PUFFS_MAX, 'the number of puffs exceeds the maximum');
    assert(Number.isFinite(time), 'the time is not finite');

    const births = puffs.flatMap((puff) => [...puff.source.from, time - puff.time]);

    return [...births, ...Array.from({ length: PUFFS_MAX * 4 - births.length }, () => 0)];
}

export class Ribbon {
    private readonly array: WebGLVertexArrayObject;
    private readonly drift: Program;
    private readonly flow: Texture;
    private readonly gpu: Gpu;
    private readonly look: RibbonLook;
    private readonly room: TargetSize;
    private readonly sparse: number;
    private readonly trail: Trail;
    private back: Sheet;
    private front: Sheet;
    private size = 1;

    constructor(gpu: Gpu, drift: Program, flow: Texture, look: RibbonLook, sparse: number) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(drift.slots.length > 0, 'the drift program has no uniforms');
        assert(flow.handle !== null, 'the handle of the flow texture is null');
        assert(look.dense > 0, 'the density of the smoke is not positive');
        assert(COLUMNS % (WIDTH * sparse) === 0, 'the columns do not fill complete bands');
        assert(ROWS % sparse === 0, 'the number of rows is not divisible by the sparse factor');

        this.drift = drift;
        this.flow = flow;
        this.gpu = gpu;
        this.look = look;
        this.room = { height: ROWS / sparse, width: COLUMNS / sparse };
        this.sparse = sparse;
        this.trail = new Trail(this.room.height, LIFE, WAIT * sparse);
        this.back = this.create_sheet();
        this.front = this.create_sheet();
        this.array = this.create_array();
    }

    private get band(): Span | null {
        const ages = this.trail.read_ages();

        if (!ages) return null;

        const { count, first } = ages;
        const drawn = Math.min(count - 1, this.room.height - 3 - first);

        return drawn > 0 ? { count: drawn, first } : null;
    }

    public get alive(): boolean {
        return this.band !== null;
    }

    public advance(puffs: readonly Puff[], stir: Stir): void {
        assert(puffs.length > 0, 'the list of puffs is empty');
        assert(stir.strength >= 0, 'the strength of the stir is negative');

        const { source, time } = at(puffs, puffs.length - 1);
        const { breath, push, size = 1 } = source;
        const fresh = this.age(puffs);
        const rows = this.trail.read_rows();
        assert(breath >= 0, 'the strength of the smoke source is negative');
        assert(is_vector(source.from, push), 'a vector of the smoke source is not valid');
        this.size = size;

        if (rows.length === 0) return;

        const { gl } = this.gpu;
        const { height, width } = this.room;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.back.buffer);
        gl.viewport(0, 0, width, height);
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
            gl.scissor(0, first, width, count);
            this.gpu.draw_pane();
        }

        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert('u_view' in values, 'the uniform u_view is missing');

        const { band } = this;

        if (!band) return;

        const { gl } = this.gpu;
        const row = WIDTH * CORNERS;

        this.gpu.use(program, {
            ...values,
            u_body: this.look.body,
            u_dense: this.look.dense,
            u_life: LIFE,
            u_places: this.front.image,
            u_row: this.trail.newest,
            u_scale: this.size,
            u_sparse: this.sparse,
        });
        gl.bindVertexArray(this.array);
        gl.drawElementsInstanced(
            gl.TRIANGLES,
            band.count * row,
            gl.UNSIGNED_SHORT,
            band.first * row * Uint16Array.BYTES_PER_ELEMENT,
            this.room.width / WIDTH,
        );
    }

    private age(puffs: readonly Puff[]): readonly Puff[] {
        assert(puffs.length <= PUFFS_MAX, 'the number of puffs exceeds the maximum');

        const fresh: Puff[] = [];

        for (const puff of puffs) {
            if (!this.trail.advance(puff.spent, puff.source.breath > BREATH_LEAST)) fresh.pop();

            fresh.push(puff);
        }

        assert(fresh.length > 0, 'the list of new puffs is empty');

        return fresh.reverse();
    }

    private create_array(): WebGLVertexArrayObject {
        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, create_band(this.room.height), gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        return array;
    }

    private create_sheet(): Sheet {
        const { gl } = this.gpu;
        const image = this.gpu.create_table(this.room);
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
