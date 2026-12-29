import { assert } from '@/assert';
import type { Gpu, Program, Texture, Uniforms } from './gpu';

const LEVELS = 4;

export interface AirShape {
    readonly depth: number;
    readonly format: number;
    readonly height: number;
    readonly kind: number;
    readonly width: number;
}

export function create_air(
    gpu: Gpu,
    program: Program,
    shape: AirShape,
    values: Uniforms = {},
): Texture {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(program.slots.length > 0, 'the program has no uniforms');
    assert(Math.min(shape.depth, shape.height, shape.width) > 0, 'a texture size is not positive');
    assert(!('u_layer' in values), 'the values already contain the uniform u_layer');

    const { gl } = gpu;
    const { depth, format, height, kind, width } = shape;
    const air = { handle: gl.createTexture(), kind, reader: null };
    const layered = kind === gl.TEXTURE_2D_ARRAY;
    gpu.bind_spare(kind, air.handle);
    gl.texStorage3D(kind, layered ? LEVELS : 1, format, width, height, depth);

    for (const side of [gl.TEXTURE_WRAP_R, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
        gl.texParameteri(kind, side, gl.REPEAT);
    }

    const small = layered ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR;
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.viewport(0, 0, width, height);

    for (let layer = 0; layer < depth; layer += 1) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, air.handle, 0, layer);
        gpu.use(program, { ...values, u_layer: (layer + 0.5) / depth });
        gpu.draw_pane();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer);

    if (layered) gpu.fill_levels(air);

    return air;
}
