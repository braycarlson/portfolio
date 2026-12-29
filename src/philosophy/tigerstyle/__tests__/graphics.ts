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
    assert(sources.length === 2, 'the program does not have 2 shaders');

    const found = new Map<string, Uniform>();

    for (const line of sources.flatMap((source) => source.split('\n'))) {
        if (!line.startsWith(UNIFORM)) continue;

        const words = line.slice(0, line.indexOf(';')).split(' ');
        const [name = '', many = '1]'] = at(words, words.length - 1).split('[');
        const kind = KINDS[at(words, words.length - 2)];
        assert(kind !== undefined, `the type of the uniform ${name} is unknown`);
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
        assert(this.samples.size > 0, 'the list of renderbuffer samples is empty');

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
        assert(texture !== null, 'the texture is null');

        return this.frame - (this.drawn.get(texture) ?? -Infinity);
    }

    public read_corners(): readonly number[] {
        assert(this.corners_last.length > 0, 'no triangles were drawn');

        return this.corners_last;
    }

    public read_layering(): Layering {
        const hides = this.open_parts.get(DEPTH);
        assert(hides !== undefined, 'the depth mask is undefined');

        return { blends: this.switches.has(BLEND), hides, tests: this.switches.has(DEPTH_TEST) };
    }

    public read_size(image: object | null): Size {
        assert(image !== undefined, 'the image is undefined');

        const size = image ? this.extents.get(image) : this.canvas;
        assert(size !== undefined, 'the size of the image is missing');

        return size;
    }

    public read_table(texture: object): Float32Array {
        assert(texture !== null, 'the texture is null');

        const table = this.tables.get(texture);
        assert(table !== undefined, 'the table has no data');

        return table;
    }

    private activate(unit: number): void {
        assert(unit >= TEXTURE_FIRST, 'the texture unit is less than TEXTURE0');

        this.unit = unit - TEXTURE_FIRST;
    }

    private attach(kind: number, part: number, image: number, handle: object): void {
        assert(kind === FRAME, 'the target is not FRAMEBUFFER');
        assert(handle !== null, 'the image is null');
        assert(image > 0, 'the image kind is not positive');
        assert([COLOR, DEPTH].includes(part), 'the attachment is not color or depth');

        this.find_frame(FRAME_DRAWN).set(part, handle);
    }

    private attach_layer(kind: number, part: number, handle: object): void {
        assert(handle !== null, 'the image is null');
        assert(kind === FRAME, 'the target is not FRAMEBUFFER');
        assert(part === COLOR, 'the attachment is not the color attachment');

        this.attach(kind, part, TEXTURE_LAYERS, handle);
    }

    private attach_shader(program: object, shader: object): void {
        assert(program !== null, 'the program is null');
        assert(shader !== null, 'the shader is null');

        const source = this.shaders.get(shader);
        assert(source !== undefined, 'the shader source is missing');

        this.programs.set(program, [...this.programs.get(program) ?? [], source]);
    }

    private bind_array(array: object | null): void {
        assert(array !== undefined, 'the vertex array is undefined');

        this.array = array;
    }

    private bind_corners(kind: number, buffer: object): void {
        assert(buffer !== null, 'the buffer is null');
        assert(kind > 0, 'the buffer kind is not positive');

        if (kind === ELEMENTS) this.corners.set(this.array, buffer);
    }

    private bind_frame(kind: number, handle: object | null): void {
        assert(this.frames.has(handle), 'the framebuffer does not exist');
        assert([FRAME, FRAME_DRAWN, FRAME_READ].includes(kind), 'the framebuffer kind is unknown');

        if (kind !== FRAME_READ) this.target = handle;
        if (kind !== FRAME_DRAWN) this.target_read = handle;
    }

    private bind_layer(kind: number, handle: object): void {
        assert(handle !== null, 'the image is null');
        assert(kind > 0, 'the renderbuffer kind is not positive');

        this.layer = handle;
    }

    private bind_reader(unit: number, reader: object | null): void {
        assert(reader !== undefined, 'the sampler is undefined');
        assert(unit >= 0, 'the texture unit is negative');

        this.readers.set(unit, reader);
    }

    private bind_texture(kind: number, handle: object): void {
        assert(handle !== null, 'the texture is null');
        assert(kind > 0, 'the texture kind is not positive');

        this.bound.set(`${kind} ${this.unit}`, handle);
    }

    private blit(): void {
        const from = this.find_frame(FRAME_READ).get(COLOR);
        assert(from !== undefined, 'the read framebuffer has no color attachment');
        assert(!this.lost.has(from), 'the color buffer was invalidated before the copy');

        this.mark(this.find_frame(FRAME_DRAWN).get(COLOR));
    }

    private clear(mask: number): void {
        assert(mask > 0, 'the clear mask is not positive');
        assert(!this.switches.has(SCISSOR_TEST), 'the scissor test is not disabled');

        for (const [bit, part] of [[COLOR_BIT, COLOR], [DEPTH_BIT, DEPTH]] as const) {
            if (Math.floor(mask / bit) % 2 === 0) continue;

            assert(this.open_parts.get(part) === true, 'writes to the cleared part are disabled');
            this.mark(this.find_frame(FRAME_DRAWN).get(part));
        }
    }

    private count_uniforms(program: object, name: number): number | true {
        assert(name !== null, 'the parameter name is null');
        assert(program !== null, 'the program is null');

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
        assert(typeof pane === 'boolean', 'the pane flag is not a boolean');
        assert(this.program !== null, 'no program is in use');

        for (const uniform of this.list_uniforms(this.program)) {
            if (uniform.texture > 0) this.find_texture(uniform);
        }

        const partly = [BLEND, DEPTH_TEST, SCISSOR_TEST].some((name) => this.switches.has(name));
        const frame = this.find_frame(FRAME_DRAWN);

        for (const image of frame.size > 0 ? frame.values() : [null]) {
            const { height, width } = this.read_size(image);
            assert(height === this.pane.height, 'the image and the viewport differ in height');
            assert(width === this.pane.width, 'the image and the viewport differ in width');
        }

        for (const [part, handle] of frame) {
            if (!this.open_parts.get(part)) continue;

            const covered = part === COLOR && pane && !partly;
            assert(covered || !this.lost.has(handle), 'the image was invalidated and not covered');
            this.mark(handle);
        }

        this.draws += 1;
        this.watch?.();
    }

    private draw_corners(...values: readonly number[]): void {
        assert(values.length > 3, 'fewer than 4 arguments were received');

        const [kind = 0, count = 0, type = 0, first = 0, instances = 1] = values;
        assert(count > 0, 'the number of corners is not positive');
        assert(instances > 0, 'the number of instances is not positive');
        assert(kind > 0, 'the primitive mode is not positive');
        assert([UNSIGNED_INT, UNSIGNED_SHORT].includes(type), 'the index type is not supported');

        const size = type === UNSIGNED_INT ? 4 : 2;
        const corners = this.corners.get(this.array);
        assert(corners !== undefined, 'the vertex array has no index buffer');
        assert(first % size === 0, 'the byte offset is not a multiple of the index size');
        assert(first + count * size <= (this.sizes.get(corners) ?? 0), 'the buffer is too small');

        const filled = this.corners_filled.get(corners)?.get(first);
        assert(filled !== undefined, 'the index buffer has no data at this offset');
        this.corners_drawn = count;
        this.corners_last = Array.from(filled.subarray(0, count));
        this.instances_drawn = instances;
        this.draw(false);
    }

    private drop(handle: object | null): void {
        assert(handle !== undefined, 'the handle is undefined');

        if (handle === null) return;

        const living = this.living.delete(handle);
        assert(living, 'the object was already deleted');
        this.lose(handle);
    }

    private fill_corners(kind: number, data: Corners | number): void {
        assert(data !== null, 'the data is null');
        assert(kind > 0, 'the buffer kind is not positive');

        const corners = this.corners.get(this.array);

        if (kind !== ELEMENTS) return;

        assert(corners !== undefined, 'the vertex array has no index buffer');
        this.corners_filled.set(corners, new Map());

        if (typeof data === 'number') {
            this.sizes.set(corners, data);
        } else {
            this.sizes.set(corners, data.byteLength);
            this.fill_some(kind, 0, data);
        }
    }

    private fill_some(kind: number, first: number, data: Corners): void {
        assert(data !== null, 'the data is null');
        assert(kind === ELEMENTS, 'the buffer kind is not ELEMENT_ARRAY_BUFFER');
        assert(first >= 0, 'the byte offset is negative');

        const corners = this.corners.get(this.array);
        assert(corners !== undefined, 'the vertex array has no index buffer');
        assert(first + data.byteLength <= (this.sizes.get(corners) ?? 0), 'the data is too long');

        this.corners_filled.get(corners)?.set(first, data.slice());
    }

    private fill_table(kind: number, ...values: readonly unknown[]): void {
        assert(kind === TEXTURE_FLAT, 'the texture kind is not TEXTURE_2D');
        assert(values.length === 8, 'the call does not have 9 arguments');

        const [width, height] = [Number(values[3]), Number(values[4])];
        const table = values[7] as Float32Array;
        assert(table.length >= width * height * 4, 'the table data is too short');
        this.tables.set(this.find_bound(kind), table.slice(0, width * height * 4));
    }

    private find_bound(kind: number): object {
        assert(kind > 0, 'the texture kind is not positive');

        const handle = this.bound.get(`${kind} ${this.unit}`);
        assert(handle !== undefined, 'no texture is bound');

        return handle;
    }

    private find_frame(kind: number): Frame {
        assert(kind > 0, 'the framebuffer kind is not positive');

        const frame = this.frames.get(kind === FRAME_READ ? this.target_read : this.target);
        assert(frame !== undefined, 'the framebuffer does not exist');

        return frame;
    }

    private find_place(program: object, name: string): Place {
        assert(name.length > 0, 'the uniform name is empty');
        assert(program !== null, 'the program is null');

        const plain = name.replace('[0]', '');
        const uniform = this.list_uniforms(program).find((other) => other.name === plain);
        assert(uniform !== undefined, `there is no uniform called ${name}`);

        return { program, uniform };
    }

    private find_sent(name: string): readonly number[] {
        assert(name.length > 0, 'the uniform name is empty');
        assert(this.program !== null, 'no program is in use');

        const values = this.sent.get(this.program)?.get(name);
        assert(values !== undefined, `the uniform ${name} has no value`);

        return values;
    }

    private find_texture({ name, texture, type }: Uniform): object {
        assert(name.length > 0, 'the uniform name is empty');
        assert(texture > 0, `the uniform ${name} is not a sampler`);
        assert(type > 0, `the type of ${name} is not positive`);

        const unit = at(this.find_sent(name), 0);
        const handle = this.bound.get(`${texture} ${unit}`);
        const compares = (this.readers.get(unit) ?? null) !== null;
        const frame = this.find_frame(FRAME_DRAWN);
        assert(handle !== undefined, `no texture is bound for ${name}`);
        assert(![...frame.values()].includes(handle), `${name} is both read and drawn`);
        assert(!this.lost.has(handle), `${name} was invalidated before it was read`);
        assert(compares === (type === SAMPLER_SHADOW), `${name} has an invalid compare mode`);

        return handle;
    }

    private find_uniform(program: object, index: number): object {
        assert(index >= 0, 'the uniform index is negative');
        assert(program !== null, 'the program is null');

        const { count, name, type } = at(this.list_uniforms(program), index);

        return { name: count > 1 ? `${name}[0]` : name, size: count, type };
    }

    private frame_pane(left: number, low: number, width: number, height: number): void {
        assert(left === 0, 'the left edge of the viewport is not 0');
        assert(low === 0, 'the lower edge of the viewport is not 0');
        assert(Math.min(height, width) > 0, 'the viewport size is not positive');

        this.pane = { height, width };
    }

    private invalidate(kind: number, parts: readonly number[]): void {
        assert(kind > 0, 'the framebuffer kind is not positive');
        assert(parts.length > 0, 'the list of attachments is empty');

        for (const part of parts) {
            const handle = this.find_frame(kind).get(part);
            assert(handle !== undefined, 'the framebuffer does not have this attachment');
            this.lose(handle);
        }
    }

    private list_uniforms(program: object): readonly Uniform[] {
        assert(program !== null, 'the program is null');

        const sources = this.programs.get(program);
        assert(sources !== undefined, 'the program has no shaders');

        const found = this.uniforms.get(program) ?? read_uniforms(sources);
        this.uniforms.set(program, found);

        return found;
    }

    private lose(handle: object): void {
        assert(handle !== null, 'the handle is null');

        this.lost.add(handle);
    }

    private mark(handle: object | undefined): void {
        assert(handle !== null, 'the handle is null');

        if (!handle) return;

        this.drawn.set(handle, this.frame);
        this.lost.delete(handle);
    }

    private mask(part: number, open: boolean): void {
        assert([COLOR, DEPTH].includes(part), 'the attachment is not color or depth');
        assert(typeof open === 'boolean', 'the open flag is not a boolean');

        this.open_parts.set(part, open);
    }

    private send(size: number, { program, uniform }: Place, values: ArrayLike<number>): void {
        assert(program === this.program, 'the uniform belongs to a program that is not in use');
        assert(size === uniform.size, `the size of ${uniform.name} is incorrect`);
        assert(values.length === size * uniform.count, `${uniform.name} has an incorrect length`);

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
        assert(place !== null, 'the uniform location is null');
        assert(size === values.length, 'the matrix has an incorrect number of values');
        assert(!turned, 'the transpose flag is not false');

        this.send(size, place, values);
    }

    private send_whole(place: Place, value: number): void {
        assert(Number.isInteger(value), 'the value of the uniform is not an integer');
        assert(place !== null, 'the uniform location is null');

        this.send(1, place, [value]);
    }

    private shrink(kind: number): void {
        assert(!this.lost.has(this.find_bound(kind)), 'the texture was already invalidated');
    }

    private store_layer(kind: number, ...values: readonly number[]): void {
        assert(kind > 0, 'the renderbuffer kind is not positive');
        assert(values.length > 3, 'the size of the renderbuffer is missing');
        assert(this.layer !== null, 'no renderbuffer is bound');

        const [samples = 0, , width = 0, height = 0] = values;
        this.extents.set(this.layer, { height, width });
        this.samples.set(this.layer, samples);
    }

    private store_texture(kind: number, ...values: readonly number[]): void {
        assert(kind > 0, 'the texture kind is not positive');
        assert(values.length > 3, 'the size of the texture is missing');

        const [, , width, height] = values;
        this.extents.set(this.find_bound(kind), { height: height ?? 0, width: width ?? 0 });
    }

    private turn_off(name: number): void {
        assert(name > 0, 'the capability is not positive');

        this.switches.delete(name);
    }

    private turn_on(name: number): void {
        assert(name > 0, 'the capability is not positive');

        this.switches.add(name);
    }

    private use(program: object): void {
        assert(this.programs.has(program), 'the program does not exist');

        this.program = program;
    }

    private write_shader(shader: object, source: string): void {
        assert(shader !== null, 'the shader is null');
        assert(source.startsWith('#version'), 'the shader has no version');

        this.shaders.set(shader, source);
    }
}
