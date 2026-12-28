import { assert } from '@/assert';
import { wait_for_turn } from './frame';

const LEVELS_MOST = 32;
const NUMBERS = 4;
const RENDERERS_SOFTWARE = Object.freeze(['basic render', 'llvmpipe', 'swiftshader']);
const RENDERER_HIDDEN = 'webkit webgl';
const UNITS_MAX = 16;
const WAITS_MOST = 1000;

export type UniformValue = ArrayLike<number> | number | Texture;
export type Uniforms = Readonly<Record<string, UniformValue>>;

export interface Copies {
    readonly buffer: WebGLBuffer;
    readonly handle: WebGLVertexArrayObject;
    readonly most: number;
    readonly stride: number;
    readonly values: Float32Array;
}

export interface Layers extends Texture {
    readonly format: number;
    readonly levels: number;
}

export interface Picture extends Size {
    readonly buffer: WebGLFramebuffer;
    readonly depth: Texture | null;
    readonly image: Texture;
}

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

export interface Size {
    readonly height: number;
    readonly width: number;
}

export interface Spot {
    readonly layer: number;
    readonly top: number;
}

export interface Texture {
    readonly handle: WebGLTexture;
    readonly kind: number;
}

export interface TextureLook {
    readonly levels: number;
    readonly repeats: boolean;
    readonly smooth: boolean;
}

type Box = readonly [number, number, number, number];

interface Slot {
    readonly name: string;
    readonly place: WebGLUniformLocation;
    readonly type: number;
    readonly unit: number | null;
    sent: Float32Array;
}

export class Gpu {
    public readonly gl: WebGL2RenderingContext;
    public readonly light: number;
    public uploads = 0;
    private readonly blank: WebGLVertexArrayObject;
    private readonly linked: number | null;
    private program: Program | null = null;
    private readonly units: (Texture | null)[] = Array.from({ length: UNITS_MAX }, () => null);

    constructor(gl: WebGL2RenderingContext) {
        assert(!gl.isContextLost(), 'the drawing context is lost');

        const parallel = gl.getExtension('KHR_parallel_shader_compile');
        this.gl = gl;
        this.blank = gl.createVertexArray();
        this.light = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F;
        this.linked = parallel?.COMPLETION_STATUS_KHR ?? null;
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

        const full = gl.getExtension('EXT_color_buffer_float');
        const half = gl.getExtension('EXT_color_buffer_half_float');

        return full || half ? new Gpu(gl) : null;
    }

    public get renderer(): string {
        const { gl } = this;
        const shown = String(gl.getParameter(gl.RENDERER)).toLowerCase();

        if (shown !== RENDERER_HIDDEN) return shown;

        const names = gl.getExtension('WEBGL_debug_renderer_info');

        return names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)).toLowerCase() : shown;
    }

    public get software(): boolean {
        const { renderer } = this;

        return RENDERERS_SOFTWARE.some((name) => renderer.includes(name));
    }

    public create_copies(most: number, parts: number): Copies {
        assert(most > 0, 'there is at least one copy');
        assert(parts > 0, 'a copy has at least one part');

        const { gl } = this;
        const buffer = gl.createBuffer();
        const handle = gl.createVertexArray();
        const stride = parts * NUMBERS;
        const values = new Float32Array(most * stride);
        gl.bindVertexArray(handle);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, values.byteLength, gl.DYNAMIC_DRAW);

        for (let part = 0; part < parts; part += 1) {
            gl.enableVertexAttribArray(part);
            gl.vertexAttribPointer(part, NUMBERS, gl.FLOAT, false, stride * 4, part * NUMBERS * 4);
            gl.vertexAttribDivisor(part, 1);
        }

        gl.bindVertexArray(null);

        return { buffer, handle, most, stride, values };
    }

    public create_layers(size: Size, count: number, format: number, levels: number): Layers {
        assert(Math.min(size.width, size.height) > 0, 'a layer has at least one pixel');
        assert(count > 0, 'there is at least one layer');
        assert(format !== 0, 'a layer has a format');
        assert(levels > 0, 'a layer has at least one level');

        const { gl } = this;
        const kind = gl.TEXTURE_2D_ARRAY;
        const texture = { format, handle: gl.createTexture(), kind, levels };
        this.bind_spare(texture);
        gl.texStorage3D(texture.kind, levels, format, size.width, size.height, count);
        this.set_look(texture, { levels, repeats: false, smooth: true });
        this.wipe_layers(texture, count);

        return texture;
    }

    public create_picture(size: Size, format: number, deep: boolean): Picture {
        assert(Math.min(size.width, size.height) > 0, 'a picture has at least one pixel');
        assert(format !== 0, 'a picture has a format');
        assert(typeof deep === 'boolean', 'a picture has a depth or it has none');

        const { gl } = this;
        const flat = { levels: 1, repeats: false, smooth: true };
        const image = this.create_texture(size, format, flat);
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, image.kind, image.handle, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (!deep) return { ...size, buffer, depth: null, image };

        const depth = this.create_texture(size, gl.DEPTH_COMPONENT24, { ...flat, smooth: false });
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, depth.kind, depth.handle, 0);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        return { ...size, buffer, depth, image };
    }

    public create_view(picture: Picture): Picture {
        assert(picture.depth !== null, 'the picture has no depth to leave out');

        const { gl } = this;
        const { handle, kind } = picture.image;
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, kind, handle, 0);

        return { ...picture, buffer, depth: null };
    }

    public create_texture({ height, width }: Size, format: number, look: TextureLook): Texture {
        assert(Math.min(width, height) > 0, 'a texture has at least one pixel');
        assert(format !== 0, 'a texture has a format');
        assert(look.levels > 0, 'a texture has at least one level');

        const { gl } = this;
        const texture = { handle: gl.createTexture(), kind: gl.TEXTURE_2D };
        const most = LEVELS_MOST - Math.clz32(Math.max(width, height));
        this.bind_spare(texture);
        gl.texStorage2D(texture.kind, Math.min(look.levels, most), format, width, height);
        this.set_look(texture, look);

        return texture;
    }

    public dispose(): void {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    public draw_copies({ handle, most }: Copies, count: number): void {
        assert(handle !== null, 'the copies have no place');
        assert(count > 0, 'there is nothing to draw');
        assert(count <= most, 'there are too many copies');

        const { gl } = this;
        gl.bindVertexArray(handle);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }

    public draw_anew(picture: Picture): void {
        assert(picture.buffer !== null, 'the place to draw into is missing');

        const { gl } = this;
        const attachments: number[] = [gl.COLOR_ATTACHMENT0];

        if (picture.depth) attachments.push(gl.DEPTH_ATTACHMENT);

        this.draw_into(picture);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, attachments);
    }

    public draw_into(picture: Picture | null): void {
        assert(picture !== undefined, 'the place to draw into is missing');

        const { gl } = this;
        const { height, width } = picture ?? gl.canvas;
        gl.bindFramebuffer(gl.FRAMEBUFFER, picture ? picture.buffer : null);
        gl.viewport(0, 0, width, height);
    }

    public draw_leaves(count: number): void {
        assert(count > 0, 'there is nothing to draw');

        const { gl } = this;
        gl.bindVertexArray(this.blank);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }

    public draw_pane(): void {
        const { gl } = this;
        gl.bindVertexArray(this.blank);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    public drop_picture({ buffer, depth, image }: Picture): void {
        assert(buffer !== null, 'there is no picture to delete');
        assert(image !== depth, 'the depth is a picture of its own');

        this.gl.deleteFramebuffer(buffer);
        this.drop_texture(image);

        if (depth) this.drop_texture(depth);
    }

    public drop_texture(texture: Texture): void {
        assert(texture.handle !== null, 'there is no texture to delete');

        for (let unit = 0; unit < UNITS_MAX; unit += 1) {
            if (this.units[unit]?.handle === texture.handle) this.units[unit] = null;
        }

        this.gl.deleteTexture(texture.handle);
    }

    public fill_layer(texture: Layers, { layer, top }: Spot, image: ImageBitmap): void {
        assert(texture.kind === this.gl.TEXTURE_2D_ARRAY, 'only a stack has layers');
        assert(layer >= 0, 'the layers are counted from zero');
        assert(top >= 0, 'the rows are counted from zero');
        assert(image.width > 0, 'the image is empty');

        const { gl } = this;
        const flat = { levels: 1, repeats: false, smooth: true };
        const sheet = this.create_texture(image, texture.format, flat);
        this.uploads += 1;
        gl.texSubImage2D(sheet.kind, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
        this.copy_sheet(sheet, image, texture, { layer, top });
        this.drop_texture(sheet);
    }

    public fill_texture(texture: Texture, image: ImageBitmap): void {
        assert(texture.kind === this.gl.TEXTURE_2D, 'an image fills a flat texture');
        assert(image.width > 0, 'the image is empty');

        const { gl } = this;
        this.uploads += 1;
        this.bind_spare(texture);
        gl.texSubImage2D(texture.kind, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(texture.kind);
    }

    public finish({ handle, shaders }: ProgramLink): Program {
        assert(shaders.length === 2, 'a program has a vertex shader and a fragment shader');
        assert(handle !== null, 'there is no program to finish');

        const { gl } = this;

        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
            const notes = shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ');

            throw new Error(`The program did not link. ${gl.getProgramInfoLog(handle)} ${notes}`);
        }

        gl.useProgram(handle);
        this.program = null;

        const slots = this.read_slots(handle);

        for (const shader of shaders) gl.deleteShader(shader);

        return { handle, slots };
    }

    public forget_depth(picture: Picture): void {
        assert(picture.depth !== null, 'the picture has no depth to forget');

        const { gl } = this;
        gl.bindFramebuffer(gl.FRAMEBUFFER, picture.buffer);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }

    public is_linked({ handle }: ProgramLink): boolean {
        assert(handle !== null, 'there is no program to ask about');

        if (this.linked === null) return true;

        return this.gl.getProgramParameter(handle, this.linked) === true;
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

    public send_copies({ buffer, most, stride, values }: Copies, count: number): void {
        assert(buffer !== null, 'the copies have no place');
        assert(values.length === most * stride, 'the copies are cut off');
        assert(count >= 0, 'the copies are counted');
        assert(count <= most, 'there are too many copies');

        if (count === 0) return;

        const { gl } = this;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, values.byteLength, gl.DYNAMIC_DRAW);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, values, 0, count * stride);
    }

    public async settle(): Promise<void> {
        const { gl } = this;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);

        if (sync === null) return;

        gl.flush();

        for (let waited = 0; waited < WAITS_MOST; waited += 1) {
            await wait_for_turn();

            if (gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) break;
        }

        gl.deleteSync(sync);
    }

    public use(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        if (this.program !== program) this.gl.useProgram(program.handle);

        this.program = program;

        for (const slot of program.slots) {
            const value = values[slot.name];

            if (value === undefined) throw new Error(`The uniform ${slot.name} has no value.`);

            if (is_texture(value)) {
                this.bind(slot, value);
            } else {
                this.send(slot, typeof value === 'number' ? [value] : value);
            }
        }
    }

    private bind({ unit }: Slot, texture: Texture): void {
        assert(unit !== null, 'a number is not a texture');
        assert(texture.handle !== null, 'there is no texture to bind');

        if (this.units[unit] === texture) return;

        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(texture.kind, texture.handle);
        this.units[unit] = texture;
    }

    private bind_spare({ handle, kind }: Texture): void {
        assert(handle !== null, 'there is no texture to change');
        assert(kind !== 0, 'a texture has a kind');

        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0 + UNITS_MAX);
        gl.bindTexture(kind, handle);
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

    private copy_pixels(from: Box, to: Box): void {
        assert(from[3] > from[1], 'there is nothing to copy');
        assert(to[3] > to[1], 'there is no place for the copy');

        const { gl } = this;
        const is_alike = from[2] === to[2];
        const filter = is_alike ? gl.NEAREST : gl.LINEAR;
        gl.blitFramebuffer(...from, ...to, gl.COLOR_BUFFER_BIT, filter);
    }

    private copy_sheet(sheet: Texture, size: Size, layers: Layers, { layer, top }: Spot): void {
        assert(sheet.handle !== null, 'there is no sheet to copy');
        assert(size.height > 0, 'the sheet has no height');
        assert(layers.levels > 0, 'a layer has at least one level');
        assert(layer >= 0, 'the layers are counted from zero');
        assert(top >= 0, 'the rows are counted from zero');

        const { gl } = this;
        const { handle, levels } = layers;
        const [source, target] = [gl.createFramebuffer(), gl.createFramebuffer()];
        const [low, wide] = [top + size.height, size.width];
        const [least, place] = [2 ** (levels - 1), gl.COLOR_ATTACHMENT0];
        assert(top % least === 0, 'the smaller versions begin between two rows');
        assert(low % least === 0, 'the smaller versions end between two rows');

        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target);
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, place, sheet.kind, sheet.handle, 0);
        gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, place, handle, 0, layer);
        this.copy_pixels([0, 0, wide, size.height], [0, top, wide, low]);

        for (let level = 1; level < levels; level += 1) {
            const [from, to] = [2 ** (level - 1), 2 ** level];
            gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, place, handle, level - 1, layer);
            gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, place, handle, level, layer);

            this.copy_pixels(
                [0, top / from, wide / from, low / from],
                [0, top / to, wide / to, low / to],
            );
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(source);
        gl.deleteFramebuffer(target);
    }

    private read_slots(handle: WebGLProgram): readonly Slot[] {
        const { gl } = this;
        assert(gl.isProgram(handle), 'there is no program to read');

        const kinds: readonly number[] = [gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY];
        const total = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
        let units = 0;

        const slots = Array.from({ length: total }, (_, index) => {
            const info = gl.getActiveUniform(handle, index);
            assert(info !== null, 'the program lost one of its uniforms');

            const place = gl.getUniformLocation(handle, info.name);
            assert(place !== null, `the uniform ${info.name} has no place`);

            const { name, type } = info;
            const unit = kinds.includes(type) ? units : null;

            if (unit !== null) {
                gl.uniform1i(place, unit);
                units += 1;
            }

            return { name: name.replace('[0]', ''), place, sent: new Float32Array(), type, unit };
        });

        assert(units <= UNITS_MAX, 'the shader reads too many textures');

        return slots;
    }

    private send(slot: Slot, values: ArrayLike<number>): void {
        assert(slot.type !== 0, 'a uniform has a type');
        assert(values.length > 0, 'a uniform holds at least one number');

        if (is_sent(slot.sent, values)) return;
        if (slot.sent.length !== values.length) slot.sent = new Float32Array(values.length);

        const { gl } = this;
        const { name, place, sent, type } = slot;
        sent.set(values);

        switch (type) {
            case gl.FLOAT:
                gl.uniform1fv(place, sent);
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
            case gl.FLOAT_MAT4:
                gl.uniformMatrix4fv(place, false, sent);
                break;
            default:
                throw new Error(`The uniform ${name} has a type this page never uses.`);
        }
    }

    private set_look({ handle, kind }: Texture, { levels, repeats, smooth }: TextureLook): void {
        assert(handle !== null, 'there is no texture to change');
        assert(kind !== 0, 'a texture has a kind');
        assert(levels > 0, 'a texture has at least one level');
        assert(typeof repeats === 'boolean', 'a texture repeats or it does not');
        assert(typeof smooth === 'boolean', 'a texture is smooth or it is not');

        const { gl } = this;
        const near = smooth ? gl.LINEAR : gl.NEAREST;
        const wrap = repeats ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : near);
        gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, near);
        gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    }

    private wipe_layers({ handle, kind }: Texture, count: number): void {
        assert(handle !== null, 'there is no texture to wipe');
        assert(kind === this.gl.TEXTURE_2D_ARRAY, 'only a stack has layers');
        assert(count > 0, 'there is at least one layer');

        const { gl } = this;
        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);

        for (let layer = 0; layer < count; layer += 1) {
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, handle, 0, layer);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }

        gl.deleteFramebuffer(buffer);
    }
}

function is_sent(sent: Float32Array, values: ArrayLike<number>): boolean {
    assert(sent !== values, 'the values are compared with themselves');
    assert(values.length > 0, 'there is nothing to send');

    if (sent.length !== values.length) return false;

    for (let index = 0; index < sent.length; index += 1) {
        if (sent[index] !== Math.fround(values[index] ?? 0)) return false;
    }

    return true;
}

function is_texture(value: UniformValue): value is Texture {
    assert(value !== null, 'a uniform needs a value');

    return typeof value === 'object' ? 'handle' in value : false;
}
