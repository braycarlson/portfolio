import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Size } from '../engine/gpu';
import { STRIPS } from '../engine/strips';

const CAPITALS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const FLAT: Size = Object.freeze({ height: 512, width: 1024 });
const GAP = 64;
const KIND_FLAT = 'TEXTURE_2D';
const KIND_STACK = 'TEXTURE_2D_ARRAY';
const LAYER_BLITTED = 0;
const PAGE = 1024;
const RELIEF = '-relief';
const SHUT = 'u_shut';
const STRIP = 'strip-';
const UNIFORM = 'uniform ';

const KINDS: Readonly<Record<string, string>> = Object.freeze({
    'float': 'FLOAT',
    'mat4': 'FLOAT_MAT4',
    'sampler2D': 'SAMPLER_2D',
    'sampler2DArray': 'SAMPLER_2D_ARRAY',
    'vec2': 'FLOAT_VEC2',
    'vec3': 'FLOAT_VEC3',
    'vec4': 'FLOAT_VEC4',
});

export interface Graphics {
    readonly canvas: HTMLCanvasElement;
    readonly device: FakeDevice;
    readonly gl: WebGL2RenderingContext;
}

export interface FakeRow {
    readonly level: number;
    readonly name: string;
    readonly row: number;
}

interface FakeArray {
    parts: number;
}

interface FakeBuffer {
    readonly held: Map<number, FakeHeld>;
}

interface FakeHeld {
    readonly layer: number;
    readonly level: number;
    readonly texture: FakeTexture;
}

interface FakeImage extends ImageBitmap {
    readonly name: string;
}

interface FakeProgram {
    readonly index: number;
    readonly sources: string[];
}

interface FakeShader {
    source: string;
}

interface FakeTexture {
    format: string;
    levels: number;
    readonly pages: Map<string, FakePage>;
    tall: number;
}

interface FakeUniform {
    readonly name: string;
    readonly type: number;
}

interface FakeUniformPlace {
    readonly name: string;
}

type FakePage = (FakeRow | null)[];
type Upload = readonly [number, number, number, number, number, number, FakeImage];

export class FakeDevice {
    public readonly canvas: Size;
    public chip = 'a chip that draws nothing';
    public readonly drawn = new Set<string>();
    public pictures = 0;
    public readonly shuts: number[] = [];
    private array: FakeArray | null = null;
    private blend = '';
    private buffer: FakeBuffer | null = null;
    private depth = '';
    private equation = '';
    private is_lost = false;
    private readonly names: string[] = [];
    private readonly on = new Set<number>();
    private program: FakeProgram | null = null;
    private programs = 0;
    private shut = 0;
    private source: FakeBuffer | null = null;
    private texture: FakeTexture | null = null;

    constructor(canvas: Size) {
        assert(canvas.width > 0, 'the canvas has no width');
        assert(canvas.height > 0, 'the canvas has no height');

        this.canvas = canvas;
    }

    public attach_shader({ sources }: FakeProgram, { source }: FakeShader): void {
        assert(source.length > 0, 'the shader is empty');
        assert(sources.length < 2, 'a program has two shaders');

        sources.push(source);
    }

    public bind_framebuffer(kind: number, buffer: FakeBuffer | null): void {
        assert(kind > 0, 'a picture is read or drawn');
        assert(buffer?.held.size !== Infinity, 'the picture never ends');

        if (kind !== this.find_number('DRAW_FRAMEBUFFER')) this.source = buffer;
        if (kind !== this.find_number('READ_FRAMEBUFFER')) this.buffer = buffer;
    }

    public bind_texture(kind: number, texture: FakeTexture): void {
        assert(kind > 0, 'a texture has a kind');
        assert(texture !== null, 'there is no texture to bind');

        this.texture = texture;
    }

    public bind_vertex_array(array: FakeArray | null): void {
        assert(array !== undefined, 'there is no such array');

        this.array = array;
    }

    public blend_equation(kind: number): void {
        assert(kind > 0, 'the colors are mixed in some way');

        this.equation = this.find_name(kind);
    }

    public blend_func(source: number, target: number): void {
        assert(source > 0, 'the new color has a share');
        assert(target > 0, 'the old color has a share');

        this.blend = `${this.find_name(source)} ${this.find_name(target)}`;
    }

    public blit_framebuffer(...box: readonly number[]): void {
        assert(box.length === 10, 'a blit has two boxes, a mask, and a filter');

        const seen = find_page(find_held(this.source));
        const made = find_page({ ...find_held(this.buffer), layer: LAYER_BLITTED });
        const [low, high, top, end] = [at(box, 1), at(box, 3), at(box, 5), at(box, 7)];
        const by = (high - low) / (end - top);
        assert(by === 1 || by === 2, 'a picture is copied whole or at half its size');

        for (let row = 0; row < end - top; row += 1) {
            made[top + row] = by === 1 ? at(seen, low + row) : merge_rows(seen, low + row * 2);
        }
    }

    public client_wait_sync(): number {
        return this.find_number('ALREADY_SIGNALED');
    }

    public copy_tex_sub_image3d(...box: readonly number[]): void {
        assert(box.length === 9, 'a copy has a size, a layer, and two corners');
        assert(this.texture !== null, 'there is no texture to copy into');

        const [level, top, layer] = [at(box, 1), at(box, 3), at(box, 4)];
        const [low, tall] = [at(box, 6), at(box, 8)];
        const seen = find_page(find_held(this.source));
        const made = find_page({ layer, level, texture: this.texture });

        for (let row = 0; row < tall; row += 1) made[top + row] = at(seen, low + row);
    }

    public create_framebuffer(): FakeBuffer {
        return { held: new Map() };
    }

    public create_program(): FakeProgram {
        this.programs += 1;

        return { index: this.programs - 1, sources: [] };
    }

    public create_shader(): FakeShader {
        return { source: '' };
    }

    public create_texture(): FakeTexture {
        return { format: '', levels: 0, pages: new Map(), tall: 0 };
    }

    public create_vertex_array(): FakeArray {
        return { parts: 0 };
    }

    public depth_func(kind: number): void {
        assert(kind > 0, 'the depths are compared in some way');

        this.depth = this.find_name(kind);
    }

    public disable(what: number): void {
        assert(what > 0, 'there is nothing to switch off');

        this.on.delete(what);
    }

    public draw_arrays(shape: number, first: number, count: number): void {
        assert(shape >= 0, 'nobody knows what to draw');
        assert(first === 0, 'the corners are counted from zero');
        assert(count > 0, 'there is nothing to draw');

        this.note(shape);
    }

    public draw_arrays_instanced(
        shape: number,
        first: number,
        count: number,
        copies: number,
    ): void {
        assert(shape >= 0, 'nobody knows what to draw');
        assert(first === 0, 'the corners are counted from zero');
        assert(Math.min(count, copies) > 0, 'there is nothing to draw');

        this.note(shape);
    }

    public enable(what: number): void {
        assert(what > 0, 'there is nothing to switch on');

        this.on.add(what);
    }

    public enable_vertex_attrib_array(): void {
        assert(this.array !== null, 'nobody asked for an array');

        this.array.parts += 1;
    }

    public fence_sync(): object {
        return {};
    }

    public find_number(name: string): number {
        assert(name === name.toUpperCase(), 'a number of WebGL is written in capitals');

        if (!this.names.includes(name)) this.names.push(name);

        const value = (this.names.indexOf(name) + 1) * GAP;
        assert(value > 0, 'the number was forgotten');

        return value;
    }

    public framebuffer_texture2d(
        kind: number,
        place: number,
        by: number,
        texture: FakeTexture,
        level: number,
    ): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(by > 0, 'a texture has a kind');
        assert(texture.format.length > 0, 'the texture has no format');
        assert(level < texture.levels, 'the texture has fewer sizes');

        this.attach(kind, place, { layer: 0, level, texture });
    }

    public framebuffer_texture_layer(
        kind: number,
        place: number,
        texture: FakeTexture,
        level: number,
        layer: number,
    ): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(texture.format.length > 0, 'the texture has no format');
        assert(level < texture.levels, 'the texture has fewer sizes');
        assert(layer >= 0, 'the layers are counted from zero');

        this.attach(kind, place, { layer, level, texture });
    }

    public generate_mipmap(kind: number): void {
        assert(this.find_name(kind) === KIND_FLAT, 'only a flat texture is made smaller');
        assert(this.texture !== null, 'there is no texture to make smaller');

        const { texture } = this;

        for (let level = 1; level < texture.levels; level += 1) {
            const seen = find_page({ layer: 0, level: level - 1, texture });
            const made = find_page({ layer: 0, level, texture });

            for (let row = 0; row < made.length; row += 1) made[row] = merge_rows(seen, row * 2);
        }
    }

    public get_active_uniform(program: FakeProgram, index: number): FakeUniform {
        assert(program.sources.length === 2, 'a program has two shaders');
        assert(index >= 0, 'the uniforms are counted from zero');

        return at(this.list_uniforms(program), index);
    }

    public get_extension(name: string): object | null {
        assert(name.length > 0, 'an extension has a name');

        return { 'loseContext': this.lose.bind(this) };
    }

    public get_parameter(): string {
        return this.chip;
    }

    public get_program_parameter(program: FakeProgram, what: number): boolean | number {
        assert(program.sources.length === 2, 'a program has two shaders');
        assert(what >= 0, 'nobody asked anything');

        if (what !== this.find_number('ACTIVE_UNIFORMS')) return !this.is_lost;
        return this.list_uniforms(program).length;
    }

    public get_uniform_location(program: FakeProgram, name: string): FakeUniformPlace {
        assert(program.sources.length === 2, 'a program has two shaders');
        assert(name.length > 0, 'a uniform has a name');

        return { name };
    }

    public is_context_lost(): boolean {
        return this.is_lost;
    }

    public is_program(): boolean {
        return true;
    }

    public lose(): void {
        this.is_lost = true;
    }

    public shader_source(shader: FakeShader, source: string): void {
        assert(shader.source.length === 0, 'a shader is written once');
        assert(source.length > 0, 'the shader is empty');

        shader.source = source;
    }

    public tex_storage2d(...shape: readonly number[]): void {
        assert(shape.length === 5, 'a flat texture has two sides');
        assert(Math.min(...shape) > 0, 'the texture is empty');

        this.store(KIND_FLAT, shape);
    }

    public tex_storage3d(...shape: readonly number[]): void {
        assert(shape.length === 6, 'a stack has two sides and a number of layers');
        assert(Math.min(...shape) > 0, 'the texture is empty');

        this.store(KIND_STACK, shape);
    }

    public tex_sub_image2d(...[, level, , top, , , { height, name }]: Upload): void {
        assert(level === 0, 'only the largest version comes from a file');
        assert(top === 0, 'a picture fills its texture from the first row');
        assert(height > 0, 'the picture has no height');
        assert(name.length > 0, 'a picture has a name');
        assert(this.texture !== null, 'there is no texture to fill');

        const made = find_page({ layer: 0, level, texture: this.texture });

        for (let row = 0; row < height; row += 1) made[row] = { level, name, row };
    }

    public uniform1fv({ name }: FakeUniformPlace, values: Float32Array): void {
        assert(name.length > 0, 'a uniform has a name');
        assert(values.length > 0, 'a uniform holds at least one number');

        if (name === SHUT) this.shut = at(values, 0);
    }

    public use_program(program: FakeProgram): void {
        assert(program.sources.length === 2, 'a program has two shaders');

        this.program = program;
    }

    private attach(kind: number, place: number, held: FakeHeld): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(held.texture.format.length > 0, 'the texture has no format');

        const buffer = kind === this.find_number('READ_FRAMEBUFFER') ? this.source : this.buffer;
        assert(buffer !== null, 'the screen has no texture');
        buffer.held.set(place, held);
    }

    private find_name(value: number): string {
        assert(value % GAP === 0, 'this is two numbers in one');

        const name = this.names[value / GAP - 1];
        assert(name !== undefined, 'this number has no name');

        return name;
    }

    private is_on(name: string): boolean {
        assert(name.length > 0, 'a switch has a name');

        return this.on.has(this.find_number(name));
    }

    private list_uniforms({ sources }: FakeProgram): readonly FakeUniform[] {
        assert(sources.length === 2, 'a program has two shaders');

        const all = sources.join('\n');
        const lines = all.split('\n').filter((line) => line.startsWith(UNIFORM));

        const uniforms = [...new Set(lines)].map((line) => {
            const [, kind = '', name = ''] = line.slice(0, -1).split(' ');
            const type = KINDS[kind];
            assert(type !== undefined, `nobody knows a ${kind}`);

            const [plain = ''] = name.split('[');
            const type_number = this.find_number(type);

            return { is_used: all.split(plain).length > 2, name: plain, type: type_number };
        });

        return uniforms.filter(({ is_used }) => is_used);
    }

    private note(shape: number): void {
        assert(shape >= 0, 'nobody knows what to draw');
        assert(this.program !== null, 'nobody chose a program');
        assert(!this.is_lost, 'the drawing context is lost');

        const held = this.buffer ? [...this.buffer.held.values()] : null;
        const formats = held?.map(({ texture }) => texture.format).sort() ?? ['the screen'];
        const blend = this.is_on('BLEND') ? `${this.equation} ${this.blend}` : 'covering';
        const depth = this.is_on('DEPTH_TEST') ? this.depth : 'any depth';
        const parts = this.array?.parts ?? 0;
        const into = `into ${formats.join('+')}`;

        if (this.buffer === null) {
            this.pictures += 1;
            this.shuts.push(this.shut);
        }

        this.drawn.add([
            this.program.index,
            `${this.find_name(shape)} with ${parts} parts`,
            into,
            blend,
            depth,
        ].join(', '));
    }

    private store(wanted: string, shape: readonly number[]): void {
        assert(this.texture !== null, 'there is no texture to store');
        assert(wanted.length > 0, 'a kind has a name');
        assert(shape.length > 4, 'the texture has no height');

        const name = this.find_name(at(shape, 0));
        assert(name === wanted, `a ${name} is stored in another way`);

        this.texture.format = this.find_name(at(shape, 2));
        this.texture.levels = at(shape, 1);
        this.texture.tall = at(shape, 4);
    }
}

export async function draw_image(name: string): Promise<ImageBitmap> {
    assert(name.length > 0, 'a picture has a name');

    const { height, width } = find_size(name);
    assert(height > 0, 'the picture has no height');

    const image: FakeImage = { close: ignore, height, name, width };

    return image;
}

export function open_graphics(size: Size): Graphics {
    assert(size.width > 0, 'the canvas has no width');
    assert(size.height > 0, 'the canvas has no height');

    const canvas = {
        ...size,
        'clientHeight': size.height,
        'clientWidth': size.width,
        'getContext': open_context,
        'isConnected': true,
    };

    const device = new FakeDevice(canvas);
    const gl = new Proxy(device, { get: read_name }) as unknown as WebGL2RenderingContext;

    function open_context(): WebGL2RenderingContext {
        return gl;
    }

    return { canvas: canvas as unknown as HTMLCanvasElement, device, gl };
}

export function read_page(
    texture: WebGLTexture,
    layer: number,
    level: number,
): readonly (FakeRow | null)[] {
    assert(texture !== null, 'there is no texture to read');
    assert(layer >= 0, 'the layers are counted from zero');
    assert(level >= 0, 'the sizes are counted from zero');

    return find_page({ layer, level, texture: texture as unknown as FakeTexture });
}

function find_held(buffer: FakeBuffer | null): FakeHeld {
    assert(buffer !== null, 'nothing is copied from the screen or to it');

    const held = [...buffer.held.values()];
    assert(held.length === 1, 'only a picture without a depth is copied');

    return at(held, 0);
}

function find_page({ layer, level, texture }: FakeHeld): FakePage {
    assert(layer >= 0, 'the layers are counted from zero');
    assert(level < texture.levels, 'the texture has fewer sizes');
    assert(texture.tall > 0, 'the texture has no height');

    const name = `${layer} ${level}`;
    const known = texture.pages.get(name);

    if (known) return known;

    const page = Array.from({ length: Math.max(1, texture.tall >> level) }, () => null);
    texture.pages.set(name, page);

    return page;
}

function find_size(name: string): Size {
    assert(name.length > 0, 'a picture has a name');

    if (!name.startsWith(STRIP)) return FLAT;

    const by = name.endsWith(RELIEF) ? 2 : 1;
    const { tall } = at(STRIPS, Number(at(name.split('-'), 1)));
    assert(tall % by === 0, 'the strip ends between two rows');

    return { height: tall / by, width: PAGE / by };
}

function ignore(): void {
    return undefined;
}

function is_capital(letter: string): boolean {
    assert(letter.length > 0, 'there is no letter');

    return CAPITALS.includes(letter);
}

function merge_rows(page: FakePage, row: number): FakeRow | null {
    assert(page.length > 0, 'the page has no rows');
    assert(row >= 0, 'the rows are counted from zero');
    assert(row % 2 === 0, 'a smaller row begins between two others');

    const [upper, lower] = [page[row], page[row + 1]];

    if (!upper) return null;
    if (upper.name !== lower?.name) return null;
    if (upper.row % 2 !== 0) return null;

    return { level: upper.level + 1, name: upper.name, row: upper.row / 2 };
}

function read_name(device: FakeDevice, name: string | symbol): unknown {
    assert(typeof name === 'string', 'WebGL is asked by name');
    assert(device.canvas.width > 0, 'the canvas has no width');

    if (name === name.toUpperCase()) return device.find_number(name);

    const value: unknown = Reflect.get(device, translate(name), device);

    if (typeof value === 'function') return value.bind(device);
    return value ?? ignore;
}

function translate(name: string): string {
    assert(name.length > 0, 'nothing has no name');

    const letters = [...name].map((letter, index) => {
        const begins = is_capital(letter) && !is_capital(name[index - 1] ?? 'A');
        const follows = begins && Number.isNaN(Number(name[index - 1]));

        return follows ? `_${letter.toLowerCase()}` : letter.toLowerCase();
    });

    return letters.join('');
}
