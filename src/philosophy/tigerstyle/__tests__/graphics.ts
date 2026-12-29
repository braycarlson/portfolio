import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { Gpu } from '../engine/gpu';
import { create_context } from './fakes';

const BLEND = 0x0be2;
const COLOR = 0x8ce0;
const COLOR_BIT = 0x4000;
const DEPTH = 0x8d00;
const DEPTH_BIT = 0x0100;
const DEPTH_TEST = 0x0b71;
const ELEMENTS = 0x8893;
const FRAME = 0x8d40;
const FRAME_DRAWN = 0x8ca9;
const FRAME_READ = 0x8ca8;
const SAMPLER_SHADOW = 0x8b62;
const SCISSOR_TEST = 0x0c11;
const TEXTURE_FIRST = 0x84c0;
const TEXTURE_FLAT = 0x0de1;
const TEXTURE_LAYERS = 0x8c1a;
const TEXTURE_SOLID = 0x806f;
const UNIFORM = 'uniform ';
const UNIFORMS = 0x8b86;
const UNSIGNED_INT = 0x1405;
const UNSIGNED_SHORT = 0x1403;

const NAMES = Object.freeze({
    'ACTIVE_UNIFORMS': UNIFORMS,
    'BLEND': BLEND,
    'COLOR_ATTACHMENT0': COLOR,
    'COLOR_BUFFER_BIT': COLOR_BIT,
    'DEPTH_ATTACHMENT': DEPTH,
    'DEPTH_BUFFER_BIT': DEPTH_BIT,
    'DEPTH_TEST': DEPTH_TEST,
    'DRAW_FRAMEBUFFER': FRAME_DRAWN,
    'ELEMENT_ARRAY_BUFFER': ELEMENTS,
    'FLOAT': 0x1406,
    'FLOAT_MAT3': 0x8b5b,
    'FLOAT_MAT4': 0x8b5c,
    'FLOAT_VEC2': 0x8b50,
    'FLOAT_VEC3': 0x8b51,
    'FLOAT_VEC4': 0x8b52,
    'FRAMEBUFFER': FRAME,
    'INT': 0x1404,
    'READ_FRAMEBUFFER': FRAME_READ,
    'SAMPLER_2D': 0x8b5e,
    'SAMPLER_2D_ARRAY': 0x8dc1,
    'SAMPLER_2D_SHADOW': SAMPLER_SHADOW,
    'SAMPLER_3D': 0x8b5f,
    'SCISSOR_TEST': SCISSOR_TEST,
    'TEXTURE0': TEXTURE_FIRST,
    'TEXTURE_2D': TEXTURE_FLAT,
    'TEXTURE_2D_ARRAY': TEXTURE_LAYERS,
    'TEXTURE_3D': TEXTURE_SOLID,
    'UNSIGNED_INT': UNSIGNED_INT,
    'UNSIGNED_SHORT': UNSIGNED_SHORT,
});

const KINDS: Readonly<Record<string, Kind>> = Object.freeze({
    float: { size: 1, texture: 0, type: NAMES['FLOAT'] },
    int: { size: 1, texture: 0, type: NAMES['INT'] },
    mat3: { size: 9, texture: 0, type: NAMES['FLOAT_MAT3'] },
    mat4: { size: 16, texture: 0, type: NAMES['FLOAT_MAT4'] },
    'sampler2D': { size: 1, texture: TEXTURE_FLAT, type: NAMES['SAMPLER_2D'] },
    'sampler2DArray': { size: 1, texture: TEXTURE_LAYERS, type: NAMES['SAMPLER_2D_ARRAY'] },
    'sampler2DShadow': { size: 1, texture: TEXTURE_FLAT, type: SAMPLER_SHADOW },
    'sampler3D': { size: 1, texture: TEXTURE_SOLID, type: NAMES['SAMPLER_3D'] },
    vec2: { size: 2, texture: 0, type: NAMES['FLOAT_VEC2'] },
    vec3: { size: 3, texture: 0, type: NAMES['FLOAT_VEC3'] },
    vec4: { size: 4, texture: 0, type: NAMES['FLOAT_VEC4'] },
});

interface Kind {
    readonly size: number;
    readonly texture: number;
    readonly type: number;
}

interface Layering {
    readonly blends: boolean;
    readonly hides: boolean;
    readonly tests: boolean;
}

interface Uniform extends Kind {
    readonly count: number;
    readonly name: string;
}

interface Place {
    readonly program: object;
    readonly uniform: Uniform;
}

type Corners = Uint16Array | Uint32Array;
type Frame = Map<number, object>;

interface Size {
    readonly height: number;
    readonly width: number;
}

function read_uniforms(sources: readonly string[]): readonly Uniform[] {
    assert(sources.length === 2, 'a program has a vertex shader and a fragment shader');

    const found = new Map<string, Uniform>();

    for (const line of sources.flatMap((source) => source.split('\n'))) {
        if (!line.startsWith(UNIFORM)) continue;

        const words = line.slice(0, line.indexOf(';')).split(' ');
        const [name = '', many = '1]'] = at(words, words.length - 1).split('[');
        const kind = KINDS[at(words, words.length - 2)];
        assert(kind !== undefined, `the uniform ${name} has a type nobody knows`);
        found.set(name, { ...kind, count: Number(many.replace(']', '')), name });
    }

    return [...found.values()];
}

export class FakeGraphics {
    public readonly canvas = { height: 90, width: 160 };
    public readonly living = new Set<object>();
    public corners_drawn = 0;
    public frame = 0;
    public instances_drawn = 0;
    public watch: (() => void) | null = null;
    private readonly bound = new Map<string, object>();
    private readonly corners = new Map<object | null, object>();
    private readonly corners_filled = new Map<object, Map<number, Corners>>();
    private readonly drawn = new Map<object, number>();
    private readonly extents = new Map<object, Size>();
    private readonly frames = new Map<object | null, Frame>([[null, new Map()]]);
    private readonly lost = new Set<object>();
    private readonly open_parts = new Map([[COLOR, true], [DEPTH, true]]);
    private readonly programs = new Map<object, readonly string[]>();
    private readonly readers = new Map<number, object | null>();
    private readonly samples = new Map<object, number>();
    private readonly sent = new Map<object, Map<string, readonly number[]>>();
    private readonly shaders = new Map<object, string>();
    private readonly sizes = new Map<object, number>();
    private readonly switches = new Set<number>();
    private readonly tables = new Map<object, Float32Array>();
    private readonly uniforms = new Map<object, readonly Uniform[]>();
    private array: object | null = null;
    private corners_last: readonly number[] = [];
    private draws = 0;
    private layer: object | null = null;
    private pane: Size = { height: 0, width: 0 };
    private program: object | null = null;
    private target: object | null = null;
    private target_read: object | null = null;
    private unit = 0;

    public get count(): number {
        return this.draws;
    }

    public get has_target(): boolean {
        return this.target !== null;
    }

    public list_samples(): readonly string[] {
        assert(this.samples.size > 0, 'nothing has samples');

        return [...this.samples].map(([layer, samples]) => {
            const { height, width } = this.read_size(layer);

            return `${width}x${height} ${samples}`;
        });
    }

    public open(): Gpu {
        return new Gpu(create_context({
            ...NAMES,
            canvas: this.canvas,
            'activeTexture': this.activate.bind(this),
            'attachShader': this.attach_shader.bind(this),
            'bindBuffer': this.bind_corners.bind(this),
            'bindFramebuffer': this.bind_frame.bind(this),
            'bindRenderbuffer': this.bind_layer.bind(this),
            'bindSampler': this.bind_reader.bind(this),
            'bindTexture': this.bind_texture.bind(this),
            'bindVertexArray': this.bind_array.bind(this),
            'blitFramebuffer': this.blit.bind(this),
            'bufferData': this.fill_corners.bind(this),
            'bufferSubData': this.fill_some.bind(this),
            'clear': this.clear.bind(this),
            'colorMask': this.mask.bind(this, COLOR),
            'createFramebuffer': this.create_frame.bind(this),
            'createRenderbuffer': this.create_image.bind(this),
            'createTexture': this.create_image.bind(this),
            'deleteFramebuffer': this.drop.bind(this),
            'deleteRenderbuffer': this.drop.bind(this),
            'deleteTexture': this.drop.bind(this),
            'depthMask': this.mask.bind(this, DEPTH),
            'disable': this.turn_off.bind(this),
            'drawArrays': this.draw.bind(this, true),
            'drawElements': this.draw_corners.bind(this),
            'drawElementsInstanced': this.draw_corners.bind(this),
            'enable': this.turn_on.bind(this),
            'framebufferRenderbuffer': this.attach.bind(this),
            'framebufferTexture2D': this.attach.bind(this),
            'framebufferTextureLayer': this.attach_layer.bind(this),
            'generateMipmap': this.shrink.bind(this),
            'getActiveUniform': this.find_uniform.bind(this),
            'getProgramParameter': this.count_uniforms.bind(this),
            'getUniformLocation': this.find_place.bind(this),
            'invalidateFramebuffer': this.invalidate.bind(this),
            'renderbufferStorageMultisample': this.store_layer.bind(this),
            'shaderSource': this.write_shader.bind(this),
            'texStorage2D': this.store_texture.bind(this),
            'texStorage3D': this.store_texture.bind(this),
            'texSubImage2D': this.fill_table.bind(this),
            'uniform1fv': this.send.bind(this, 1),
            'uniform1i': this.send_whole.bind(this),
            'uniform2fv': this.send.bind(this, 2),
            'uniform3fv': this.send.bind(this, 3),
            'uniform4fv': this.send.bind(this, 4),
            'uniformMatrix3fv': this.send_matrix.bind(this, 9),
            'uniformMatrix4fv': this.send_matrix.bind(this, 16),
            'useProgram': this.use.bind(this),
            'viewport': this.frame_pane.bind(this),
        }));
    }

    public read(): ReadonlyMap<string, object | readonly number[]> {
        const { program } = this;
        assert(program !== null, 'no program is in use');

        return new Map(this.list_uniforms(program).map((uniform) => {
            const { name, texture } = uniform;
            const value = texture > 0 ? this.find_texture(uniform) : this.find_sent(name);

            return [name, value];
        }));
    }

    public read_age(texture: object): number {
        assert(texture !== null, 'there is no such texture');

        return this.frame - (this.drawn.get(texture) ?? -Infinity);
    }

    public read_corners(): readonly number[] {
        assert(this.corners_last.length > 0, 'no triangles were drawn');

        return this.corners_last;
    }

    public read_layering(): Layering {
        const hides = this.open_parts.get(DEPTH);
        assert(hides !== undefined, 'the depth is masked or it is open');

        return { blends: this.switches.has(BLEND), hides, tests: this.switches.has(DEPTH_TEST) };
    }

    public read_size(image: object | null): Size {
        assert(image !== undefined, 'the frame of the page is null');

        const size = image ? this.extents.get(image) : this.canvas;
        assert(size !== undefined, 'the image has no size');

        return size;
    }

    public read_table(texture: object): Float32Array {
        assert(texture !== null, 'there is no such texture');

        const table = this.tables.get(texture);
        assert(table !== undefined, 'the table was never filled');

        return table;
    }

    private activate(unit: number): void {
        assert(unit >= TEXTURE_FIRST, 'the units are counted from the first one');

        this.unit = unit - TEXTURE_FIRST;
    }

    private attach(kind: number, part: number, image: number, handle: object): void {
        assert(kind === FRAME, 'an image belongs to a frame');
        assert(handle !== null, 'there is no image');
        assert(image > 0, 'an image has a kind');
        assert([COLOR, DEPTH].includes(part), 'a frame has a color and a depth');

        this.find_frame(FRAME_DRAWN).set(part, handle);
    }

    private attach_layer(kind: number, part: number, handle: object): void {
        assert(handle !== null, 'there is no image');
        assert(kind === FRAME, 'an image belongs to a frame');
        assert(part === COLOR, 'only colors have layers');

        this.attach(kind, part, TEXTURE_LAYERS, handle);
    }

    private attach_shader(program: object, shader: object): void {
        assert(program !== null, 'there is no program');
        assert(shader !== null, 'there is no shader');

        const source = this.shaders.get(shader);
        assert(source !== undefined, 'the shader is empty');

        this.programs.set(program, [...this.programs.get(program) ?? [], source]);
    }

    private bind_array(array: object | null): void {
        assert(array !== undefined, 'there is a shape or there is none');

        this.array = array;
    }

    private bind_corners(kind: number, buffer: object): void {
        assert(buffer !== null, 'there is no buffer');
        assert(kind > 0, 'a buffer has a kind');

        if (kind === ELEMENTS) this.corners.set(this.array, buffer);
    }

    private bind_frame(kind: number, handle: object | null): void {
        assert(this.frames.has(handle), 'there is no such frame');
        assert([FRAME, FRAME_DRAWN, FRAME_READ].includes(kind), 'a frame is drawn or read');

        if (kind !== FRAME_READ) this.target = handle;
        if (kind !== FRAME_DRAWN) this.target_read = handle;
    }

    private bind_layer(kind: number, handle: object): void {
        assert(handle !== null, 'there is no image');
        assert(kind > 0, 'an image has a kind');

        this.layer = handle;
    }

    private bind_reader(unit: number, reader: object | null): void {
        assert(reader !== undefined, 'there is a reader or there is none');
        assert(unit >= 0, 'the units are counted from zero');

        this.readers.set(unit, reader);
    }

    private bind_texture(kind: number, handle: object): void {
        assert(handle !== null, 'there is no texture');
        assert(kind > 0, 'a texture has a kind');

        this.bound.set(`${kind} ${this.unit}`, handle);
    }

    private blit(): void {
        const from = this.find_frame(FRAME_READ).get(COLOR);
        assert(from !== undefined, 'the frame has no colors to copy');
        assert(!this.lost.has(from), 'the colors were thrown away before they were copied');

        this.mark(this.find_frame(FRAME_DRAWN).get(COLOR));
    }

    private clear(mask: number): void {
        assert(mask > 0, 'there is nothing to clear');
        assert(!this.switches.has(SCISSOR_TEST), 'only a part of the frame is cleared');

        for (const [bit, part] of [[COLOR_BIT, COLOR], [DEPTH_BIT, DEPTH]] as const) {
            if (Math.floor(mask / bit) % 2 === 0) continue;

            assert(this.open_parts.get(part) === true, 'a masked part is never cleared');
            this.mark(this.find_frame(FRAME_DRAWN).get(part));
        }
    }

    private count_uniforms(program: object, name: number): number | true {
        assert(name !== null, 'there is no question');
        assert(program !== null, 'there is no program');

        return name === UNIFORMS ? this.list_uniforms(program).length : true;
    }

    private create_frame(): object {
        const frame = this.create_image();
        this.frames.set(frame, new Map());

        return frame;
    }

    private create_image(): object {
        const image = {};
        this.living.add(image);

        return image;
    }

    private draw(pane: boolean): void {
        assert(typeof pane === 'boolean', 'a pane covers the whole frame');
        assert(this.program !== null, 'nothing is drawn without a program');

        for (const uniform of this.list_uniforms(this.program)) {
            if (uniform.texture > 0) this.find_texture(uniform);
        }

        const partly = [BLEND, DEPTH_TEST, SCISSOR_TEST].some((name) => this.switches.has(name));
        const frame = this.find_frame(FRAME_DRAWN);

        for (const image of frame.size > 0 ? frame.values() : [null]) {
            const { height, width } = this.read_size(image);
            assert(height === this.pane.height, 'an image is not drawn at its own height');
            assert(width === this.pane.width, 'an image is not drawn at its own width');
        }

        for (const [part, handle] of frame) {
            if (!this.open_parts.get(part)) continue;

            const covered = part === COLOR && pane && !partly;
            assert(covered || !this.lost.has(handle), 'this is drawn over what was thrown away');
            this.mark(handle);
        }

        this.draws += 1;
        this.watch?.();
    }

    private draw_corners(...values: readonly number[]): void {
        assert(values.length > 3, 'nobody knows which corners are drawn');

        const [kind = 0, count = 0, type = 0, first = 0, instances = 1] = values;
        assert(count > 0, 'nothing is drawn');
        assert(instances > 0, 'a shape is drawn at least once');
        assert(kind > 0, 'a shape is made of triangles');
        assert([UNSIGNED_INT, UNSIGNED_SHORT].includes(type), 'corners are whole numbers');

        const size = type === UNSIGNED_INT ? 4 : 2;
        const corners = this.corners.get(this.array);
        assert(corners !== undefined, 'the shape has no corners');
        assert(first % size === 0, 'the first corner lies between two numbers');
        assert(first + count * size <= (this.sizes.get(corners) ?? 0), 'some corners are missing');

        const filled = this.corners_filled.get(corners)?.get(first);
        assert(filled !== undefined, 'the corners were never filled');
        this.corners_drawn = count;
        this.corners_last = Array.from(filled.subarray(0, count));
        this.instances_drawn = instances;
        this.draw(false);
    }

    private drop(handle: object | null): void {
        assert(handle !== undefined, 'there is something to drop or there is nothing');

        if (handle === null) return;

        const living = this.living.delete(handle);
        assert(living, 'this was dropped before');
        this.lose(handle);
    }

    private fill_corners(kind: number, data: Corners | number): void {
        assert(data !== null, 'there is nothing to store');
        assert(kind > 0, 'a buffer has a kind');

        const corners = this.corners.get(this.array);

        if (kind !== ELEMENTS) return;

        assert(corners !== undefined, 'the corners have no buffer');
        this.corners_filled.set(corners, new Map());

        if (typeof data === 'number') {
            this.sizes.set(corners, data);
        } else {
            this.sizes.set(corners, data.byteLength);
            this.fill_some(kind, 0, data);
        }
    }

    private fill_some(kind: number, first: number, data: Corners): void {
        assert(data !== null, 'there is nothing to store');
        assert(kind === ELEMENTS, 'only corners are stored in parts');
        assert(first >= 0, 'the corners are counted from zero');

        const corners = this.corners.get(this.array);
        assert(corners !== undefined, 'the corners have no buffer');
        assert(first + data.byteLength <= (this.sizes.get(corners) ?? 0), 'the buffer is full');

        this.corners_filled.get(corners)?.set(first, data.slice());
    }

    private fill_table(kind: number, ...values: readonly unknown[]): void {
        assert(kind === TEXTURE_FLAT, 'a table is a flat texture');
        assert(values.length === 8, 'a table has a place, a size and some numbers');

        const [width, height] = [Number(values[3]), Number(values[4])];
        const table = values[7] as Float32Array;
        assert(table.length >= width * height * 4, 'the table is missing numbers');
        this.tables.set(this.find_bound(kind), table.slice(0, width * height * 4));
    }

    private find_bound(kind: number): object {
        assert(kind > 0, 'a texture has a kind');

        const handle = this.bound.get(`${kind} ${this.unit}`);
        assert(handle !== undefined, 'no texture is bound');

        return handle;
    }

    private find_frame(kind: number): Frame {
        assert(kind > 0, 'a frame is drawn or read');

        const frame = this.frames.get(kind === FRAME_READ ? this.target_read : this.target);
        assert(frame !== undefined, 'there is no such frame');

        return frame;
    }

    private find_place(program: object, name: string): Place {
        assert(name.length > 0, 'a uniform has a name');
        assert(program !== null, 'there is no program');

        const plain = name.replace('[0]', '');
        const uniform = this.list_uniforms(program).find((other) => other.name === plain);
        assert(uniform !== undefined, `there is no uniform called ${name}`);

        return { program, uniform };
    }

    private find_sent(name: string): readonly number[] {
        assert(name.length > 0, 'a uniform has a name');
        assert(this.program !== null, 'no program is in use');

        const values = this.sent.get(this.program)?.get(name);
        assert(values !== undefined, `the uniform ${name} was never sent`);

        return values;
    }

    private find_texture({ name, texture, type }: Uniform): object {
        assert(name.length > 0, 'a uniform has a name');
        assert(texture > 0, `${name} is not a texture`);
        assert(type > 0, `${name} has no type`);

        const unit = at(this.find_sent(name), 0);
        const handle = this.bound.get(`${texture} ${unit}`);
        const compares = (this.readers.get(unit) ?? null) !== null;
        const frame = this.find_frame(FRAME_DRAWN);
        assert(handle !== undefined, `${name} has no texture`);
        assert(![...frame.values()].includes(handle), `${name} is read while it is drawn`);
        assert(!this.lost.has(handle), `${name} was thrown away before it was read`);
        assert(compares === (type === SAMPLER_SHADOW), `${name} is read in the wrong way`);

        return handle;
    }

    private find_uniform(program: object, index: number): object {
        assert(index >= 0, 'the uniforms are counted from zero');
        assert(program !== null, 'there is no program');

        const { count, name, type } = at(this.list_uniforms(program), index);

        return { name: count > 1 ? `${name}[0]` : name, size: count, type };
    }

    private frame_pane(left: number, low: number, width: number, height: number): void {
        assert(left === 0, 'an image is drawn from its corner');
        assert(low === 0, 'an image is drawn from its corner');
        assert(Math.min(height, width) > 0, 'an image has at least one pixel');

        this.pane = { height, width };
    }

    private invalidate(kind: number, parts: readonly number[]): void {
        assert(kind > 0, 'a frame is drawn or read');
        assert(parts.length > 0, 'nothing is thrown away');

        for (const part of parts) {
            const handle = this.find_frame(kind).get(part);
            assert(handle !== undefined, 'the frame has no such part');
            this.lose(handle);
        }
    }

    private list_uniforms(program: object): readonly Uniform[] {
        assert(program !== null, 'there is no program');

        const sources = this.programs.get(program);
        assert(sources !== undefined, 'the program has no shaders');

        const found = this.uniforms.get(program) ?? read_uniforms(sources);
        this.uniforms.set(program, found);

        return found;
    }

    private lose(handle: object): void {
        assert(handle !== null, 'there is nothing to throw away');

        this.lost.add(handle);
    }

    private mark(handle: object | undefined): void {
        assert(handle !== null, 'a frame has a part or it has none');

        if (!handle) return;

        this.drawn.set(handle, this.frame);
        this.lost.delete(handle);
    }

    private mask(part: number, open: boolean): void {
        assert([COLOR, DEPTH].includes(part), 'a frame has a color and a depth');
        assert(typeof open === 'boolean', 'a part is masked or it is open');

        this.open_parts.set(part, open);
    }

    private send(size: number, { program, uniform }: Place, values: ArrayLike<number>): void {
        assert(program === this.program, 'the uniform belongs to a program that is not in use');
        assert(size === uniform.size, `${uniform.name} is sent as something else`);
        assert(values.length === size * uniform.count, `${uniform.name} is not sent whole`);

        const sent = this.sent.get(program) ?? new Map<string, readonly number[]>();
        sent.set(uniform.name, Array.from(values));
        this.sent.set(program, sent);
    }

    private send_matrix(
        size: number,
        place: Place,
        turned: boolean,
        values: ArrayLike<number>,
    ): void {
        assert(place !== null, 'the uniform has no place');
        assert(size === values.length, 'a matrix is sent whole');
        assert(!turned, 'a matrix is sent column by column');

        this.send(size, place, values);
    }

    private send_whole(place: Place, value: number): void {
        assert(Number.isInteger(value), 'the uniform is not a whole number');
        assert(place !== null, 'the uniform has no place');

        this.send(1, place, [value]);
    }

    private shrink(kind: number): void {
        assert(!this.lost.has(this.find_bound(kind)), 'nothing is left to shrink');
    }

    private store_layer(kind: number, ...values: readonly number[]): void {
        assert(kind > 0, 'an image has a kind');
        assert(values.length > 3, 'an image has a size');
        assert(this.layer !== null, 'no image is bound');

        const [samples = 0, , width = 0, height = 0] = values;
        this.extents.set(this.layer, { height, width });
        this.samples.set(this.layer, samples);
    }

    private store_texture(kind: number, ...values: readonly number[]): void {
        assert(kind > 0, 'a texture has a kind');
        assert(values.length > 3, 'a texture has a size');

        const [, , width, height] = values;
        this.extents.set(this.find_bound(kind), { height: height ?? 0, width: width ?? 0 });
    }

    private turn_off(name: number): void {
        assert(name > 0, 'a switch has a name');

        this.switches.delete(name);
    }

    private turn_on(name: number): void {
        assert(name > 0, 'a switch has a name');

        this.switches.add(name);
    }

    private use(program: object): void {
        assert(this.programs.has(program), 'there is no such program');

        this.program = program;
    }

    private write_shader(shader: object, source: string): void {
        assert(shader !== null, 'there is no shader');
        assert(source.startsWith('#version'), 'the shader has no version');

        this.shaders.set(shader, source);
    }
}
