import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';

const HOME = join(import.meta.dir, '..', '..');
const PHILOSOPHY = join(HOME, 'src', 'philosophy');

const PAGES = Object.freeze(readdirSync(PHILOSOPHY).filter(is_page).sort());

function is_page(name: string): boolean {
    assert(name.length > 0, 'a folder has a name');

    return existsSync(join(PHILOSOPHY, name, 'main.ts'));
}

function read_words(name: string): string {
    assert(is_page(name), 'only a page has a shell');

    const shell = readFileSync(join(HOME, name, 'index.html'), 'utf8');
    const [, body = ''] = shell.split('<body>');
    const [, notice = ''] = body.split('<noscript>');
    const [words = ''] = notice.split('</noscript>');

    return words.trim();
}

describe('a browser that runs no scripts', () => {
    test('has pages to open', () => {
        expect(PAGES).toContain('testing');
    });

    test.each(PAGES)('reads on %s why the page is empty', (name) => {
        expect(read_words(name)).toContain('JavaScript');
    });
});
