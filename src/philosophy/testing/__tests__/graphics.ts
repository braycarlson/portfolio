import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Size } from '../engine/gpu';
import { STRIPS } from '../engine/strips';

const CAPITALS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const FLAT: Size = Object.freeze({ height: 512, width: 1024 });
const GAP = 64;
const KIND_FLAT = 'TEXTURE_2D';
const KIND_STACK = 'TEXTURE_2D_ARRAY';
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

interface FakeArray {
    parts: number;
}

interface FakeBuffer {
    readonly formats: Map<number, string>;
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
}

interface FakeUniform {
    readonly name: string;
    readonly type: number;
}

interface FakeUniformPlace {
    readonly name: string;
}

export class FakeDevice {
    public readonly canvas: Size;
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
        assert(buffer?.formats.size !== Infinity, 'the picture never ends');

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

    public client_wait_sync(): number {
        return this.find_number('ALREADY_SIGNALED');
    }

    public create_framebuffer(): FakeBuffer {
        return { formats: new Map() };
    }

    public create_program(): FakeProgram {
        this.programs += 1;

        return { index: this.programs - 1, sources: [] };
    }

    public create_shader(): FakeShader {
        return { source: '' };
    }

    public create_texture(): FakeTexture {
        return { format: '' };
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

    public framebuffer_texture2d(kind: number, place: number, by: number, to: FakeTexture): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(by > 0, 'a texture has a kind');
        assert(to.format.length > 0, 'the texture has no format');

        this.attach(kind, place, to);
    }

    public framebuffer_texture_layer(kind: number, place: number, to: FakeTexture): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(to.format.length > 0, 'the texture has no format');

        this.attach(kind, place, to);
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
        return 'a chip that draws nothing';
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

    public tex_storage2d(kind: number, levels: number, format: number): void {
        assert(kind > 0, 'a texture has a kind');
        assert(Math.min(levels, format) > 0, 'the texture is empty');

        this.store(kind, KIND_FLAT, format);
    }

    public tex_storage3d(kind: number, levels: number, format: number): void {
        assert(kind > 0, 'a texture has a kind');
        assert(Math.min(levels, format) > 0, 'the texture is empty');

        this.store(kind, KIND_STACK, format);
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

    private attach(kind: number, place: number, { format }: FakeTexture): void {
        assert(Math.min(kind, place) > 0, 'the texture hangs nowhere');
        assert(format.length > 0, 'the texture has no format');

        if (kind === this.find_number('READ_FRAMEBUFFER')) return;

        assert(this.buffer !== null, 'the screen has no texture');
        this.buffer.formats.set(place, format);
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

        const formats = this.buffer ? [...this.buffer.formats.values()].sort() : ['the screen'];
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

    private store(kind: number, wanted: string, format: number): void {
        assert(this.texture !== null, 'there is no texture to store');
        assert(kind > 0, 'a texture has a kind');
        assert(wanted.length > 0, 'a kind has a name');
        assert(format > 0, 'a texture has a format');

        const name = this.find_name(kind);
        assert(name === wanted, `a ${name} is stored in another way`);

        this.texture.format = this.find_name(format);
    }
}

export async function draw_image(name: string): Promise<ImageBitmap> {
    assert(name.length > 0, 'a picture has a name');

    const { height, width } = find_size(name);
    assert(height > 0, 'the picture has no height');

    return { close: ignore, height, width };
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
