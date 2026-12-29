import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';

const HEADER = 'for (';
const KINDS = Object.freeze(['.ts', '.vue']);
const PAGE = join(import.meta.dir, '..');

function list_sources(): readonly string[] {
    const names = readdirSync(PAGE, { recursive: true }).map(String);

    return names.filter((name) => (
        !name.includes('__tests__') && KINDS.some((kind) => name.endsWith(kind))
    ));
}

function read_header(source: string): string {
    assert(source.length > 0, 'the source text is empty');

    let depth = 1;
    let end = 0;

    for (; depth > 0; end += 1) {
        assert(end < source.length, 'the header of the loop is not closed');

        if (source.charAt(end) === '(') depth += 1;
        if (source.charAt(end) === ')') depth -= 1;
    }

    return source.slice(0, end - 1);
}

describe('the headers of the for loops', () => {
    const headers = list_sources().flatMap((name) => (
        readFileSync(join(PAGE, name), 'utf8').split(HEADER).slice(1).map((rest) => (
            [name, read_header(rest)] as const
        ))
    ));

    test('more than 100 headers are found', () => {
        expect(headers.length).toBeGreaterThan(100);
    });

    test('do not contain a slash, which can stop the build', () => {
        expect(headers.filter(([, header]) => header.includes('/'))).toEqual([]);
    });
});
