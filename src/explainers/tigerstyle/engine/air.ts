import { assert } from '@/utils/assert';
import type { Gpu, Program, Texture } from './gpu';

export function create_air(gpu: Gpu, program: Program, size: number): Texture {
    assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
    assert(program.slots.length > 0, 'the air has nothing to blow');
    assert(size > 0, 'there is no air');

    const { gl } = gpu;
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, handle);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, size, size, size);

    for (const side of [gl.TEXTURE_WRAP_R, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
        gl.texParameteri(gl.TEXTURE_3D, side, gl.REPEAT);
    }

    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.viewport(0, 0, size, size);

    for (let layer = 0; layer < size; layer += 1) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, handle, 0, layer);
        gpu.use(program, { u_layer: (layer + 0.5) / size });
        gpu.draw_pane();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer);

    return { handle, kind: gl.TEXTURE_3D, reader: null };
}
