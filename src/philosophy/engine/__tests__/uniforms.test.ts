import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { list_uniforms } from '../uniforms';

const FLOAT = 5126;
const FLOAT_VEC4 = 35666;

interface Listed {
    readonly name: string;
    readonly placed: boolean;
    readonly type: number;
}

class FakeProgram {
    private readonly uniforms: readonly Listed[];

    constructor(uniforms: readonly Listed[]) {
        assert(uniforms.length > 0, 'the program has no uniforms');

        this.uniforms = uniforms;
    }

    public count(): number {
        return this.uniforms.length;
    }

    public find(program: FakeProgram, name: string): object | null {
        assert(program === this, 'this is another program');
        assert(name.length > 0, 'a uniform has a name');

        return this.uniforms.find((one) => one.name === name)?.placed ? { name } : null;
    }

    public read(program: FakeProgram, index: number): Listed | null {
        assert(program === this, 'this is another program');
        assert(index >= 0, 'the uniforms are counted from zero');

        return this.uniforms[index] ?? null;
    }
}

function is_lost(): boolean {
    return false;
}

function read(uniforms: readonly Listed[]): readonly (readonly [string, unknown, number])[] {
    assert(uniforms.length > 0, 'the program has no uniforms');

    const program = new FakeProgram(uniforms);

    const gl = {
        'getActiveUniform': program.read.bind(program),
        'getProgramParameter': program.count.bind(program),
        'getUniformLocation': program.find.bind(program),
        'isContextLost': is_lost,
        'isProgram': Object.is.bind(null, program),
    };

    const found = list_uniforms(
        gl as unknown as WebGL2RenderingContext,
        program as unknown as WebGLProgram,
    );

    return found.map(({ name, place, type }) => [name, place, type] as const);
}

describe('the uniforms of a program', () => {
    test('are listed with their places, and a list goes by its own name', () => {
        const uniforms = read([
            { name: 'u_time', placed: true, type: FLOAT },
            { name: 'u_balls[0]', placed: true, type: FLOAT_VEC4 },
        ]);

        expect(uniforms).toEqual([
            ['u_time', { name: 'u_time' }, FLOAT],
            ['u_balls', { name: 'u_balls[0]' }, FLOAT_VEC4],
        ]);
    });

    test('are left out where the driver found that they change nothing', () => {
        const uniforms = read([
            { name: 'u_surge', placed: false, type: FLOAT },
            { name: 'u_time', placed: true, type: FLOAT },
        ]);

        expect(uniforms.map(([name]) => name)).toEqual(['u_time']);
    });
});
