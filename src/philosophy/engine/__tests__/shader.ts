import { assert } from '@/assert';

export function read_constant(source: string, name: string): number {
    assert(source.length > 0, 'the shader is empty');
    assert(name.length > 0, 'a constant has a name');

    const head = `const float ${name} = `;
    const line = source.split('\n').find((text) => text.startsWith(head));
    assert(line !== undefined, `the shader has no constant called ${name}`);

    return Number.parseFloat(line.slice(head.length));
}
