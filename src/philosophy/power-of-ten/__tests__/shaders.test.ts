import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import {
    create_kit_sources,
    create_shared_sources,
    create_sparks_source,
    type Kit,
} from '@/philosophy/engine/kit';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import type { ProgramSource } from '@/philosophy/engine/gpu';

const KITS = Object.freeze([...new Set(PAGES.map((_, index) => find_source(index).kit))]);
const STATEMENT_ENDS = Object.freeze([')', ';', '{', '}']);

function count_outputs({ fragment }: ProgramSource): number {
    assert(fragment.startsWith('#version'), 'the fragment shader has no version');

    const lines = fragment.split('\n');
    const plain = lines.filter((line) => line.startsWith('out '));
    const placed = lines.filter((line) => line.startsWith('layout('));
    assert(plain.length + placed.length > 0, 'the program draws nothing');

    return plain.length + placed.length;
}

function find_ignored(source: string): readonly string[] {
    assert(source.startsWith('#version'), 'the shader has no version');

    return list_answering(source).filter((name) => is_ignored(source, name));
}

function is_ignored(source: string, name: string): boolean {
    assert(name.length > 0, 'a function has a name');
    assert(source.includes(`${name}(`), 'the shader has no such function');

    return source.split(`${name}(`).slice(0, -1).some((before) => {
        const text = before.trimEnd();

        return text.endsWith(' else') || STATEMENT_ENDS.includes(text.slice(-1));
    });
}

function list_answering(source: string): readonly string[] {
    assert(source.length > 0, 'the shader is empty');

    const heads = source.split('\n').map((line) => line.split('(')).filter((parts) => (
        parts.length > 1
    ));

    const names = heads.flatMap(([head = '']) => {
        const [kind = '', name = '', ...rest] = head.split(' ');

        return rest.length > 0 || ['', 'void'].includes(kind) || name === '' ? [] : [name];
    });

    return [...new Set(names)];
}

function list_programs(): readonly (readonly [string, ProgramSource])[] {
    const kits = KITS.flatMap((kit, index) => list_kit_programs(kit, index));
    assert(kits.length > KITS.length, 'every kit has a scene and some fog');

    return [...Object.entries(create_shared_sources()), ...kits];
}

function list_kit_programs(kit: Kit, index: number): readonly (readonly [string, ProgramSource])[] {
    assert(KITS.includes(kit), 'no page uses this kit');
    assert(index >= 0, 'the kits are counted from zero');

    const { fog, glow, scene } = create_kit_sources(kit);
    const sparks = kit.sparks ? create_sparks_source(kit.sparks, kit.constants ?? {}) : null;
    const programs = Object.entries({ fog, glow, scene, sparks });

    return programs.flatMap(([name, source]) => (
        source ? [[`${name} ${index}`, source] as const] : []
    ));
}

describe('the programs that a browser on Windows hands to Direct3D', () => {
    test('use whatever a function returns, because ignoring it crashed the compiler', () => {
        const programs = list_programs();

        const ignored = programs.flatMap(([name, { fragment, vertex }]) => (
            [fragment, vertex].flatMap(find_ignored).map((found) => `${found} in ${name}`)
        ));

        const scenes = programs.filter(([name]) => name.startsWith('scene '));

        expect(scenes.length).toBe(KITS.length);
        expect(scenes.every(([, { fragment }]) => list_answering(fragment).length > 9)).toBeTrue();
        expect(ignored).toEqual([]);
    });

    test('have one output, because a second one is compiled again in the first frame', () => {
        const several = list_programs().filter(([, source]) => count_outputs(source) > 1);

        expect(several.map(([name]) => name)).toEqual(['sort']);
    });
});
