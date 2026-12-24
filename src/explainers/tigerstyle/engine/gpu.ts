import { assert } from '@/utils/assert';
import { at } from '@/explainers/engine/vector';

const LEVELS_MOST = 32;
const RENDERERS_SOFTWARE = Object.freeze(['basic render', 'llvmpipe', 'swiftshader']);
const UNITS_MAX = 16;

export interface Program {
    readonly handle: WebGLProgram;
    readonly slots: readonly Slot[];
}

export interface ProgramLink {
    readonly handle: WebGLProgram;
    readonly shaders: readonly WebGLShader[];
}

export interface ProgramSource {
    readonly fragment: string;
    readonly vertex: string;
}

export interface Target {
    readonly buffer: WebGLFramebuffer;
    readonly depth: WebGLRenderbuffer | null;
    readonly height: number;
    readonly image: Texture;
    readonly width: number;
}

export interface TargetDeep {
    readonly buffer: WebGLFramebuffer;
    readonly height: number;
    readonly parts: readonly WebGLRenderbuffer[];
    readonly width: number;
}

export interface TargetSize {
    readonly height: number;
    readonly width: number;
}

export interface Texture {
    readonly handle: WebGLTexture;
    readonly kind: number;
    readonly reader: WebGLSampler | null;
}

export type UniformValue = ArrayLike<number> | number | Texture;
export type Uniforms = Readonly<Record<string, UniformValue>>;

interface Slot {
    readonly name: string;
    readonly place: WebGLUniformLocation;
    readonly type: number;
}

function is_texture(value: UniformValue): value is Texture {
    assert(value !== null, 'a uniform needs a value');

    return typeof value === 'object' ? 'handle' in value : false;
}

export class Gpu {
    public readonly gl: WebGL2RenderingContext;
    private readonly blank: WebGLVertexArrayObject;
    private readonly parallel: { readonly COMPLETION_STATUS_KHR: number } | null;

    constructor(gl: WebGL2RenderingContext) {
        assert(!gl.isContextLost(), 'the drawing context is lost');

        this.gl = gl;
        this.blank = gl.createVertexArray();
        this.parallel = gl.getExtension('KHR_parallel_shader_compile');
        gl.getExtension('OES_texture_float_linear');
    }

    public static open(canvas: HTMLCanvasElement): Gpu | null {
        assert(canvas.isConnected, 'the canvas is not on the page');

        const gl = canvas.getContext('webgl2', {
            alpha: false,
            antialias: false,
            depth: false,
            'powerPreference': 'high-performance',
            stencil: false,
        });

        if (!gl) return null;

        return gl.getExtension('EXT_color_buffer_float') ? new Gpu(gl) : null;
    }

    public get software(): boolean {
        const names = this.gl.getExtension('WEBGL_debug_renderer_info');

        if (!names) return false;

        const renderer = String(this.gl.getParameter(names.UNMASKED_RENDERER_WEBGL)).toLowerCase();

        return RENDERERS_SOFTWARE.some((name) => renderer.includes(name));
    }

    public create_reader(compares: boolean): WebGLSampler {
        const { gl } = this;
        const reader = gl.createSampler();
        const filter = compares ? gl.LINEAR : gl.NEAREST;
        const mode = compares ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE;
        gl.samplerParameteri(reader, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        gl.samplerParameteri(reader, gl.TEXTURE_COMPARE_MODE, mode);
        gl.samplerParameteri(reader, gl.TEXTURE_MAG_FILTER, filter);
        gl.samplerParameteri(reader, gl.TEXTURE_MIN_FILTER, filter);
        gl.samplerParameteri(reader, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.samplerParameteri(reader, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        return reader;
    }

    public create_table({ height, width }: TargetSize): Texture {
        assert(Math.min(width, height) > 0, 'a table has at least one cell');

        const { gl } = this;
        const handle = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, handle);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

        return { handle, kind: gl.TEXTURE_2D, reader: null };
    }

    public create_target({ height, width }: TargetSize, levels_most = 1): Target {
        assert(Math.min(width, height) > 0, 'a target has at least one pixel');
        assert(levels_most > 0, 'a texture has at least one level');

        const { gl } = this;
        const handle = gl.createTexture();
        const levels = Math.min(levels_most, LEVELS_MOST - Math.clz32(Math.max(width, height)));
        const small = levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR;
        gl.bindTexture(gl.TEXTURE_2D, handle);
        gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            handle,
            0,
        );

        const image = { handle, kind: gl.TEXTURE_2D, reader: null };

        return { buffer, depth: null, height, image, width };
    }

    public create_target_deep({ height, width }: TargetSize, samples: number): TargetDeep {
        assert(Math.min(width, height) > 0, 'a target has at least one pixel');
        assert(samples >= 0, 'the samples are counted');

        const { gl } = this;
        const buffer = gl.createFramebuffer();
        const color = gl.createRenderbuffer();
        const depth = gl.createRenderbuffer();
        const { RENDERBUFFER } = gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.bindRenderbuffer(RENDERBUFFER, color);
        gl.renderbufferStorageMultisample(RENDERBUFFER, samples, gl.RGBA16F, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, RENDERBUFFER, color);
        gl.bindRenderbuffer(RENDERBUFFER, depth);
        gl.renderbufferStorageMultisample(
            RENDERBUFFER,
            samples,
            gl.DEPTH_COMPONENT24,
            width,
            height,
        );
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, RENDERBUFFER, depth);

        return { buffer, height, parts: [color, depth], width };
    }

    public dispose(): void {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    public draw_into(target: Target | TargetDeep | null): void {
        assert(target !== undefined, 'the place to draw into is missing');

        const { gl } = this;
        const { height, width } = target ?? gl.canvas;
        assert(Math.min(width, height) > 0, 'there is nothing to draw into');

        gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.buffer : null);
        gl.viewport(0, 0, width, height);
    }

    public draw_pane(): void {
        const { gl } = this;
        gl.bindVertexArray(this.blank);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    public drop_target(target: Target): void {
        assert(target.width > 0, 'the target is empty');

        this.gl.deleteFramebuffer(target.buffer);
        this.gl.deleteTexture(target.image.handle);
    }

    public drop_target_deep(target: TargetDeep): void {
        assert(target.parts.length > 0, 'the target is empty');

        this.gl.deleteFramebuffer(target.buffer);

        for (const part of target.parts) this.gl.deleteRenderbuffer(part);
    }

    public fill_table(table: Texture, { height, width }: TargetSize, values: Float32Array): void {
        assert(table.kind === this.gl.TEXTURE_2D, 'a table is a flat texture');
        assert(Math.min(width, height) > 0, 'a table has at least one cell');
        assert(values.length >= width * height * 4, 'the table is missing values');

        const { gl } = this;
        gl.bindTexture(gl.TEXTURE_2D, table.handle);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, values);
    }

    public finish({ handle, shaders }: ProgramLink): Program {
        assert(shaders.length === 2, 'a program has a vertex shader and a fragment shader');
        assert(handle !== null, 'there is no program to finish');

        const { gl } = this;

        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
            const notes = shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ');

            throw new Error(`The program did not link. ${gl.getProgramInfoLog(handle)} ${notes}`);
        }

        const total = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
        const slots = Array.from({ length: total }, (_, index) => this.read_slot(handle, index));

        for (const shader of shaders) gl.deleteShader(shader);

        return { handle, slots };
    }

    public is_linked({ handle }: ProgramLink): boolean {
        assert(handle !== null, 'there is no program to ask about');

        if (!this.parallel) return true;

        return this.gl.getProgramParameter(handle, this.parallel.COMPLETION_STATUS_KHR) === true;
    }

    public link({ fragment, vertex }: ProgramSource): ProgramLink {
        assert(fragment.startsWith('#version'), 'the fragment shader has no version');
        assert(vertex.startsWith('#version'), 'the vertex shader has no version');

        const { gl } = this;
        const handle = gl.createProgram();

        const shaders = [
            this.compile(gl.VERTEX_SHADER, vertex),
            this.compile(gl.FRAGMENT_SHADER, fragment),
        ];

        for (const shader of shaders) gl.attachShader(handle, shader);

        gl.linkProgram(handle);

        return { handle, shaders };
    }

    public resolve(from: TargetDeep, into: Target): void {
        assert(from.width === into.width, 'the two targets differ in width');
        assert(from.height === into.height, 'the two targets differ in height');

        const { gl } = this;
        const { height, width } = into;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.buffer);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into.buffer);
        gl.blitFramebuffer(
            0,
            0,
            width,
            height,
            0,
            0,
            width,
            height,
            gl.COLOR_BUFFER_BIT,
            gl.NEAREST,
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    public use(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program without uniforms never changes');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { gl } = this;
        gl.useProgram(program.handle);

        let unit = 0;

        for (const slot of program.slots) {
            const value = values[slot.name];
            assert(value !== undefined, `the uniform ${slot.name} has no value`);

            if (typeof value === 'number') {
                this.send(slot, [value]);
            } else if (is_texture(value)) {
                this.bind(slot, value, unit);
                unit += 1;
            } else {
                this.send(slot, value);
            }
        }
    }

    private bind(slot: Slot, texture: Texture, unit: number): void {
        assert(slot.type !== this.gl.FLOAT, 'a number is not a texture');
        assert(texture.handle !== null, 'there is no texture to bind');
        assert(unit < UNITS_MAX, 'the shader reads too many textures');

        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(texture.kind, texture.handle);
        gl.bindSampler(unit, texture.reader);
        gl.uniform1i(slot.place, unit);
    }

    private compile(kind: number, source: string): WebGLShader {
        assert(kind !== 0, 'a shader is for vertices or for fragments');
        assert(source.length > 0, 'the shader is empty');

        const { gl } = this;
        const shader = gl.createShader(kind);
        assert(shader !== null, 'the browser made no shader');
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        return shader;
    }

    private read_slot(handle: WebGLProgram, index: number): Slot {
        assert(this.gl.isProgram(handle), 'there is no program to read');
        assert(index >= 0, 'the uniforms are counted from zero');

        const info = this.gl.getActiveUniform(handle, index);
        assert(info !== null, 'the program lost one of its uniforms');

        const place = this.gl.getUniformLocation(handle, info.name);
        assert(place !== null, `the uniform ${info.name} has no place`);

        return { name: info.name.replace('[0]', ''), place, type: info.type };
    }

    private send({ name, place, type }: Slot, list: ArrayLike<number>): void {
        assert(name.length > 0, 'a uniform has a name');
        assert(place !== null, 'a uniform has a place');
        assert(type !== 0, 'a uniform has a type');
        assert(Number.isFinite(at(list, 0)), `the uniform ${name} is not a number`);

        const { gl } = this;
        const numbers = list as Float32Array;

        switch (type) {
            case gl.FLOAT:
                gl.uniform1fv(place, numbers);
                break;
            case gl.FLOAT_VEC2:
                gl.uniform2fv(place, numbers);
                break;
            case gl.FLOAT_VEC3:
                gl.uniform3fv(place, numbers);
                break;
            case gl.FLOAT_VEC4:
                gl.uniform4fv(place, numbers);
                break;
            case gl.FLOAT_MAT4:
                gl.uniformMatrix4fv(place, false, numbers);
                break;
            case gl.INT:
                gl.uniform1iv(place, list as Int32Array);
                break;
            default:
                throw new Error(`The uniform ${name} has a type this page never uses.`);
        }
    }
}
