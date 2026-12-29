import { assert } from '@/assert';

export interface UniformPlace {
    readonly name: string;
    readonly place: WebGLUniformLocation;
    readonly type: number;
}

export function is_sent(sent: Float32Array, values: ArrayLike<number>): boolean {
    assert(values.length > 0, 'the list of values is empty');
    assert(sent !== values, 'the sent values and the new values are the same array');

    if (sent.length !== values.length) return false;

    for (let index = 0; index < sent.length; index += 1) {
        if (sent[index] !== Math.fround(values[index] ?? 0)) return false;
    }

    return true;
}

export function list_uniforms(
    gl: WebGL2RenderingContext,
    handle: WebGLProgram,
): readonly UniformPlace[] {
    assert(!gl.isContextLost(), 'the WebGL context is lost');
    assert(gl.isProgram(handle), 'the handle is not a WebGL program');

    const total = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;

    return Array.from({ length: total }, (_, index) => index).flatMap((index) => {
        const info = gl.getActiveUniform(handle, index);
        assert(info !== null, 'the program has no uniform at this index');

        const { name, type } = info;
        const place = gl.getUniformLocation(handle, name);

        return place ? [{ name: name.replace('[0]', ''), place, type }] : [];
    });
}
