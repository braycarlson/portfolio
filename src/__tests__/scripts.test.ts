import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';

const HOME = join(import.meta.dir, '..', '..');
const PHILOSOPHY = join(HOME, 'src', 'philosophy');

const PAGES = Object.freeze(readdirSync(PHILOSOPHY).filter(is_page).sort());

function is_page(name: string): boolean {
    assert(name.length > 0, 'the folder name is empty');

    return existsSync(join(PHILOSOPHY, name, 'main.ts'));
}

function read_words(name: string): string {
    assert(is_page(name), 'the folder is not a page');

    const shell = readFileSync(join(HOME, name, 'index.html'), 'utf8');
    const [, body = ''] = shell.split('<body>');
    const [, notice = ''] = body.split('<noscript>');
    const [words = ''] = notice.split('</noscript>');

    return words.trim();
}

describe('pages without JavaScript', () => {
    test('the search finds the story pages', () => {
        expect(PAGES).toContain('testing');
    });

    test.each(PAGES)('the page %s contains a notice about JavaScript', (name) => {
        expect(read_words(name)).toContain('JavaScript');
    });
});
