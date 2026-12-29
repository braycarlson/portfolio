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

const DECLARING = Object.freeze(['const int ', 'flat in ', 'flat out ', 'in ', 'out ', 'uniform ']);
const KITS = Object.freeze([...new Set(PAGES.map((_, index) => find_source(index).kit))]);
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_';
const PREFIXES = Object.freeze(['kind_', 'u_', 'v_']);
const STATEMENT_ENDS = Object.freeze([')', ';', '{', '}']);

type Named = readonly [string, ProgramSource];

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

function find_undeclared(source: string): readonly string[] {
    assert(source.startsWith('#version'), 'the shader has no version');

    const heads = source.split('\n').filter((line) => (
        DECLARING.some((start) => line.startsWith(start))
    ));

    assert(heads.length > 0, 'the shader declares nothing');

    const declared = new Set(list_words(heads.join('\n')));

    return list_words(source).filter((word) => !declared.has(word));
}

function find_unfed({ fragment, vertex }: ProgramSource): readonly string[] {
    assert(fragment !== vertex, 'one shader can not do the work of both');

    const given = new Set(vertex.split('\n'));

    const taken = fragment.split('\n').flatMap((line) => {
        if (line.startsWith('flat in ')) return [line.replace('flat in ', 'flat out ')];
        return line.startsWith('in ') ? [line.replace('in ', 'out ')] : [];
    });

    return taken.filter((line) => !given.has(line));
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

function list_kit_programs(kit: Kit, index: number, multipass: boolean): readonly Named[] {
    assert(KITS.includes(kit), 'no page uses this kit');
    assert(index >= 0, 'the kits are counted from zero');

    const sparks = kit.sparks ? create_sparks_source(kit.sparks, kit.constants ?? {}) : null;
    const programs = Object.entries({ ...create_kit_sources(kit, multipass), sparks });

    return programs.flatMap(([name, source]) => (
        source ? [[`${name} ${index}`, source] as const] : []
    ));
}

function list_programs(multipass: boolean): readonly Named[] {
    const kits = KITS.flatMap((kit, index) => list_kit_programs(kit, index, multipass));
    assert(kits.length > KITS.length, 'every kit has a scene and some fog');

    const shared = Object.entries(create_shared_sources(multipass)).flatMap(([name, source]) => (
        source ? [[name, source] as const] : []
    ));

    assert(shared.length > 0, 'the kits share nothing');

    return [...shared, ...kits];
}

function list_words(source: string): readonly string[] {
    assert(source.length > 0, 'the shader is empty');

    const words = new Set<string>();
    let word = '';

    for (const letter of `${source}\n`) {
        if (LETTERS.includes(letter)) {
            word += letter;
        } else {
            words.add(word);
            word = '';
        }
    }

    assert(word === '', 'the last word is left out');

    return [...words].filter((name) => PREFIXES.some((prefix) => name.startsWith(prefix)));
}

describe.each<[string, boolean, readonly string[]]>([
    ['a computer', false, ['scene']],
    ['a phone', true, ['bounce', 'scene']],
])('the programs for %s', (_, multipass, rays) => {
    const programs = list_programs(multipass);

    test('use whatever a function returns, because ignoring it crashed the compiler', () => {
        const ignored = programs.flatMap(([name, { fragment, vertex }]) => (
            [fragment, vertex].flatMap(find_ignored).map((found) => `${found} in ${name}`)
        ));

        const scenes = programs.filter(([name]) => rays.some((ray) => name.startsWith(`${ray} `)));

        expect(scenes.length).toBe(KITS.length * rays.length);
        expect(scenes.every(([, { fragment }]) => list_answering(fragment).length > 9)).toBeTrue();
        expect(ignored).toEqual([]);
    });

    test('have one output, because a second one is compiled again in the first frame', () => {
        const several = programs.filter(([, source]) => count_outputs(source) > 1);

        expect(several.map(([name]) => name)).toEqual(['sort']);
    });

    test('declare whatever they use', () => {
        const undeclared = programs.flatMap(([name, { fragment, vertex }]) => (
            [fragment, vertex].flatMap(find_undeclared).map((found) => `${found} in ${name}`)
        ));

        const used = programs.flatMap(([, { fragment }]) => list_words(fragment));

        expect(new Set(used).size).toBeGreaterThan(50);
        expect(undeclared).toEqual([]);
    });

    test('take in what their vertex shader gives out', () => {
        const unfed = programs.flatMap(([name, source]) => (
            find_unfed(source).map((found) => `${found} in ${name}`)
        ));

        expect(unfed).toEqual([]);
    });

    test('know their version, and whether they follow the first rays or the second ones', () => {
        const tracing = programs.filter(([, { fragment }]) => fragment.includes('void trace('));

        const wrong = tracing.filter(([name, { fragment }]) => {
            const second = name.startsWith('bounce ');
            const pass = `const bool multipass = ${multipass};\nconst bool ray_second = ${second};`;

            return !fragment.includes(pass);
        });

        expect(tracing.length).toBe(KITS.length * rays.length);
        expect(wrong.map(([name]) => name)).toEqual([]);
    });

    test('take several samples of a pixel only where no filter smooths the edges', () => {
        const several = programs.filter(([, { fragment }]) => fragment.includes(' u_samples;'));

        expect(several.length > 0).toBe(!multipass);
        expect(programs.some(([name]) => name === 'fxaa')).toBe(multipass);
    });
});
