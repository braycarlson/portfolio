import { assert } from '@/assert';
import { wait_for_turn } from './frame';
import { read_renderer } from './renderer';
import { is_sent, list_uniforms, type UniformPlace } from './uniforms';
import { at } from './vector';

const WAITS_MOST = 1000;

export interface Program {
    readonly handle: WebGLProgram;
    readonly slots: readonly Slot[];
}

export interface ProgramSource {
    readonly fragment: string;
    readonly vertex: string;
}

export interface Layer {
    readonly format: number;
    readonly smooth: boolean;
}

export interface Target {
    readonly buffer: WebGLFramebuffer;
    readonly height: number;
    readonly textures: readonly WebGLTexture[];
    readonly width: number;
}

export type UniformValue = ArrayLike<number> | number | WebGLTexture;
export type Uniforms = Readonly<Record<string, UniformValue>>;

interface Link {
    readonly done: WebGLSync;
    readonly handle: WebGLProgram;
    readonly shaders: readonly WebGLShader[];
}

interface Slot extends UniformPlace {
    sent: Float32Array;
}

export type ProgramLink = Link;

function is_list(value: UniformValue): value is ArrayLike<number> {
    assert(value !== null, 'a uniform needs a value');

    return Array.isArray(value) || ArrayBuffer.isView(value);
}

export class Gpu {
    private readonly parallel: { readonly COMPLETION_STATUS_KHR: number } | null;

    public readonly gl: WebGL2RenderingContext;
    public readonly light: number;

    constructor(gl: WebGL2RenderingContext) {
        assert(!gl.isContextLost(), 'the drawing context is lost');

        this.gl = gl;
        this.light = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F;
        this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    }

    private bind(slot: Slot, texture: WebGLTexture, unit: number): void {
        assert(slot.type !== this.gl.FLOAT, 'a number is not a texture');
        assert(texture !== null, 'there is no texture to bind');
        assert(unit < 16, 'the shader reads too many textures');

        const { gl } = this;
        const { place, type } = slot;
        const kind = type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(kind, texture);

        if (is_sent(slot.sent, [unit])) return;

        slot.sent = Float32Array.of(unit);
        gl.uniform1i(place, unit);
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

    private create_texture(width: number, height: number, layer: Layer): WebGLTexture {
        assert(Math.min(width, height) > 0, 'a texture has at least one pixel');
        assert(layer.format !== 0, 'a texture has a format');

        const { gl } = this;
        const filter = layer.smooth ? gl.LINEAR : gl.NEAREST;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, layer.format, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        return texture;
    }

    private send(slot: Slot, values: ArrayLike<number>): void {
        assert(slot.name.length > 0, 'a uniform has a name');
        assert(Number.isFinite(at(values, 0)), `the uniform ${slot.name} is not a number`);

        if (is_sent(slot.sent, values)) return;
        if (slot.sent.length !== values.length) slot.sent = new Float32Array(values.length);

        const { gl } = this;
        const { name, place, sent, type } = slot;
        sent.set(values);

        switch (type) {
            case gl.FLOAT:
                gl.uniform1fv(place, sent);
                break;
            case gl.FLOAT_MAT3:
                gl.uniformMatrix3fv(place, false, sent);
                break;
            case gl.FLOAT_VEC2:
                gl.uniform2fv(place, sent);
                break;
            case gl.FLOAT_VEC3:
                gl.uniform3fv(place, sent);
                break;
            case gl.FLOAT_VEC4:
                gl.uniform4fv(place, sent);
                break;
            case gl.INT:
                gl.uniform1i(place, at(sent, 0));
                break;
            default:
                throw new Error(`The uniform ${name} has a type this page never uses.`);
        }
    }

    public get busy(): boolean {
        return this.parallel === null;
    }

    public get mobile(): boolean {
        return read_renderer(this.gl).mobile;
    }

    public get software(): boolean {
        return read_renderer(this.gl).software;
    }

    public blend(draw: () => void): void {
        const { gl } = this;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        draw();
        gl.disable(gl.BLEND);
    }

    public cover(draw: () => void): void {
        const { gl } = this;
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        draw();
        gl.disable(gl.BLEND);
    }

    public create_target(width: number, height: number, layers: readonly Layer[]): Target {
        assert(Math.min(width, height) > 0, 'a target has at least one pixel');
        assert(layers.length > 0, 'a target has at least one texture');

        const { gl } = this;
        const buffer = gl.createFramebuffer();
        const textures = layers.map((layer) => this.create_texture(width, height, layer));

        const slots = layers.map(({ format }, index) => (
            format === gl.DEPTH_COMPONENT32F ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0 + index
        ));

        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);

        for (const [index, texture] of textures.entries()) {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, at(slots, index), gl.TEXTURE_2D, texture, 0);
        }

        gl.drawBuffers(slots.filter((slot) => slot !== gl.DEPTH_ATTACHMENT));
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        return { buffer, height, textures, width };
    }

    public create_view(target: Target, index: number): Target {
        assert(index < target.textures.length, 'the target has no such texture');
        assert(index >= 0, 'the textures are counted from zero');

        const { gl } = this;
        const buffer = gl.createFramebuffer();
        const texture = at(target.textures, index);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        return { ...target, buffer, textures: [texture] };
    }

    public dispose(): void {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    public draw_into(target: Target | null): void {
        assert(target === null || target.textures.length > 0, 'the target is empty');

        const { gl } = this;
        const { height, width } = target ?? gl.canvas;
        assert(Math.min(width, height) > 0, 'there is nothing to draw into');

        gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.buffer : null);
        gl.viewport(0, 0, width, height);
    }

    public drop_target(target: Target): void {
        assert(target.textures.length > 0, 'the target is empty');

        this.gl.deleteFramebuffer(target.buffer);

        for (const texture of target.textures) this.gl.deleteTexture(texture);
    }

    public drop_view(view: Target): void {
        assert(view.textures.length === 1, 'a view shows one texture');

        this.gl.deleteFramebuffer(view.buffer);
    }

    public finish({ done, handle, shaders }: ProgramLink): Program {
        assert(shaders.length === 2, 'a program has a vertex shader and a fragment shader');
        assert(done !== null, 'there is nothing to wait for');
        assert(handle !== null, 'there is no program to finish');

        const { gl } = this;

        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
            const notes = shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ');

            throw new Error(`The program did not link. ${gl.getProgramInfoLog(handle)} ${notes}`);
        }

        for (const shader of shaders) gl.deleteShader(shader);

        gl.deleteSync(done);

        const places = list_uniforms(gl, handle);

        return { handle, slots: places.map((place) => ({ ...place, sent: new Float32Array() })) };
    }

    public is_linked({ done, handle }: ProgramLink): boolean {
        assert(done !== null, 'there is nothing to wait for');
        assert(handle !== null, 'there is no program to ask about');

        const { gl, parallel } = this;

        if (!parallel) return this.is_past(done);

        return gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR) === true;
    }

    public is_past(mark: WebGLSync): boolean {
        assert(mark !== null, 'there is nothing to wait for');

        const { gl } = this;
        const status: unknown = gl.getSyncParameter(mark, gl.SYNC_STATUS);
        assert(typeof status === 'number', 'the browser can not tell what is drawn');

        return status === gl.SIGNALED;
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

        return { done: this.mark(), handle, shaders };
    }

    public mark(): WebGLSync {
        const { gl } = this;
        const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        assert(mark !== null, 'the browser can not tell what is drawn');
        gl.flush();

        return mark;
    }

    public static open(canvas: HTMLCanvasElement): Gpu | null {
        assert(canvas.isConnected, 'the canvas is not on the page');

        const gl = canvas.getContext('webgl2', {
            alpha: false,
            antialias: false,
            depth: false,
            'powerPreference': 'high-performance',
            'preserveDrawingBuffer': true,
            stencil: false,
        });

        if (!gl) return null;

        const full = gl.getExtension('EXT_color_buffer_float');
        const half = gl.getExtension('EXT_color_buffer_half_float');

        return full || half ? new Gpu(gl) : null;
    }

    public async settle(): Promise<void> {
        const { gl } = this;

        if (gl.isContextLost()) return;

        const mark = this.mark();

        for (let waited = 0; waited < WAITS_MOST; waited += 1) {
            await wait_for_turn();

            if (gl.isContextLost()) return;
            if (this.is_past(mark)) break;
        }

        gl.deleteSync(mark);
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
            } else if (is_list(value)) {
                this.send(slot, value);
            } else {
                this.bind(slot, value, unit);
                unit += 1;
            }
        }
    }

    public wait(): void {
        const { gl } = this;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }

    public write_depth(draw: () => void): void {
        const { gl } = this;
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.ALWAYS);
        draw();
        gl.disable(gl.DEPTH_TEST);
    }
}
