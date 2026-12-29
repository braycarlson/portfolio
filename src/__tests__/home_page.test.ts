import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { assert } from '@/assert';
import { HOME, STORIES } from '@/philosophy/stories';

const PROJECT = path.resolve(import.meta.dir, '../..');
const TEXT_EXTENSIONS: readonly string[] = Object.freeze(['.css', '.html', '.js']);

const workspace = await build_home_page();

async function build_home_page(): Promise<string> {
    const target = await mkdtemp(path.join(tmpdir(), 'home-page-'));

    await build({
        build: {
            'emptyOutDir': true,
            'outDir': path.join(target, 'dist'),
            'rollupOptions': { input: path.join(PROJECT, 'index.html') },
        },
        'cacheDir': path.join(target, 'cache'),
        'configFile': path.join(PROJECT, 'vite.config.ts'),
        'logLevel': 'silent',
        root: PROJECT,
    });

    return target;
}

async function read(name: string): Promise<string> {
    assert(name.length > 0, 'read requires a file name');

    return readFile(path.join(workspace, 'dist', name), 'utf8');
}

afterAll(async () => {
    await rm(workspace, { force: true, recursive: true });
});

describe('the home page', () => {
    test('arrives with its text in place', async () => {
        const page = await read('index.html');

        expect(page).toContain('Brayden');
        expect(page).toContain('build together.');
        expect(page).toContain('data-path="/"');
    });

    test('links to every philosophy page', async () => {
        const page = await read('index.html');

        for (const { href, name } of STORIES) {
            const target = await readFile(path.join(PROJECT, href, 'index.html'), 'utf8');

            expect(target).toContain('<title>');
            expect(page).toContain(`href="${href}"`);
            expect(page).toContain(name);
        }
    });

    test('has the place that every philosophy page leads back to', async () => {
        const page = await read('index.html');
        const [address, id] = HOME.split('#');

        expect(address).toBe('/');
        expect(page).toContain(`id="${id}"`);
    });

    test('arrives without the email address', async () => {
        const page = await read('index.html');
        const markup = page.slice(page.indexOf('<div id="app"'));

        expect(markup).toContain('href="mailto:"');
        expect(markup).not.toContain('@');
    });

    test('has no file that spells the email address out', async () => {
        const names = await readdir(path.join(workspace, 'dist'), { recursive: true });
        const texts = names.filter((name) => TEXT_EXTENSIONS.includes(path.extname(name)));

        expect(texts.length).toBeGreaterThan(3);

        for (const name of texts) {
            const text = await read(name);

            expect(text).not.toContain('@hotmail');
        }
    });
});
