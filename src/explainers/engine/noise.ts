import { assert } from '@/utils/assert';
import type { Random } from './random';

const NOISE_SIDE = 64;

export function create_noise(gl: WebGL2RenderingContext, random: Random): WebGLTexture {
    assert(!gl.isContextLost(), 'the drawing context is lost');
    assert(typeof random === 'function', 'the noise needs a source of chance');

    const grains = Uint8Array.from({ length: NOISE_SIDE ** 3 }, () => Math.floor(random() * 256));
    const side = NOISE_SIDE;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, side, side, side);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, side, side, side, gl.RED, gl.UNSIGNED_BYTE, grains);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    return texture;
}
