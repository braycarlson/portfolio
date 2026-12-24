import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/utils/assert';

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
    assert(source.length > 0, 'a loop has a header');

    let depth = 1;
    let end = 0;

    for (; depth > 0; end += 1) {
        assert(end < source.length, 'the header of a loop is never closed');

        if (source.charAt(end) === '(') depth += 1;
        if (source.charAt(end) === ')') depth -= 1;
    }

    return source.slice(0, end - 1);
}

describe('the loops of the page', () => {
    const headers = list_sources().flatMap((name) => (
        readFileSync(join(PAGE, name), 'utf8').split(HEADER).slice(1).map((rest) => (
            [name, read_header(rest)] as const
        ))
    ));

    test('are all looked at', () => {
        expect(headers.length).toBeGreaterThan(100);
    });

    test('divide nothing in their header, which can stop the build', () => {
        expect(headers.filter(([, header]) => header.includes('/'))).toEqual([]);
    });
});
