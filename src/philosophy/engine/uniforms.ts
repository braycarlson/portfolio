import { assert } from '@/assert';

export interface UniformPlace {
    readonly name: string;
    readonly place: WebGLUniformLocation;
    readonly type: number;
}

export function is_sent(sent: Float32Array, values: ArrayLike<number>): boolean {
    assert(values.length > 0, 'there is nothing to send');
    assert(sent !== values, 'the numbers are compared with themselves');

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
    assert(!gl.isContextLost(), 'the drawing context is lost');
    assert(gl.isProgram(handle), 'there is no program to read');

    const total = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;

    return Array.from({ length: total }, (_, index) => index).flatMap((index) => {
        const info = gl.getActiveUniform(handle, index);
        assert(info !== null, 'the program lost one of its uniforms');

        const { name, type } = info;
        const place = gl.getUniformLocation(handle, name);

        return place ? [{ name: name.replace('[0]', ''), place, type }] : [];
    });
}
