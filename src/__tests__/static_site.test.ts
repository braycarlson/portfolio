import { afterAll, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { build } from 'vite';
import { assert } from '@/assert';
import { static_site } from '../../static_site';

const MARKUP = "<h1>Costs $& and $' and $1</h1>";
const ROOT_EMPTY = '<div id="app"></div>';
const RULE = 'h1{content:"$&"}';
const RULE_SHARED = 'p{color:red}';
const RULE_STORY = 'h2{color:navy}';

const SOURCES = Object.freeze({
    'index.html': [
        '<!DOCTYPE html>',
        '<html><head><title>Site</title></head>',
        `<body>${ROOT_EMPTY}<script type="module" src="/src/main.js"></script></body></html>`,
    ],
    'package.json': ['{ "type": "module" }'],
    'poem/index.html': [
        '<!DOCTYPE html>',
        '<html><head><title>Poem</title></head>',
        `<body>${ROOT_EMPTY}<script type="module" src="/src/poem.js"></script></body></html>`,
    ],
    'src/main.css': [RULE],
    'src/main.js': ["import './main.css';", "console.log('ready');"],
    'src/poem.js': ["import { speak } from './shared.js';", "speak('poem');"],
    'src/render.ts': [
        'export async function render(path: string): Promise<string> {',
        `    return path === '/' ? ${JSON.stringify(MARKUP)} : '';`,
        '}',
    ],
    'src/shared.css': [RULE_SHARED],
    'src/shared.js': [
        "import './shared.css';",
        'export function speak(words) { console.log(words); }',
    ],
    'src/story.css': [RULE_STORY],
    'src/story.js': [
        "import { speak } from './shared.js';",
        "import './story.css';",
        "speak('story');",
    ],
    'story/index.html': [
        '<!DOCTYPE html>',
        '<html><head><title>Story</title></head>',
        `<body>${ROOT_EMPTY}<script type="module" src="/src/story.js"></script></body></html>`,
    ],
});

const project = await build_project();

async function build_project(): Promise<string> {
    const root = await mkdtemp(path.join(tmpdir(), 'static-site-'));

    for (const [name, lines] of Object.entries(SOURCES)) {
        const file = path.join(root, name);

        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, lines.join('\n'));
    }

    const pages = Object.keys(SOURCES).filter((name) => name.endsWith('.html'));

    await build({
        build: { 'rolldownOptions': { input: pages.map((name) => path.join(root, name)) } },
        'cacheDir': path.join(root, 'cache'),
        'configFile': false,
        'logLevel': 'silent',
        plugins: [static_site()],
        root,
    });

    return root;
}

async function read(name: string): Promise<Buffer> {
    assert(name.length > 0, 'read requires a file name');

    return readFile(path.join(project, 'dist', name));
}

afterAll(async () => {
    await rm(project, { force: true, recursive: true });
});

describe('static_site', () => {
    test('the home page is the shell with its markup and styles filled in', async () => {
        const home = String(await read('index.html'));
        const shell = String(await read('shell.html'));
        const start = shell.indexOf('<link rel="stylesheet"');
        const link = shell.slice(start, shell.indexOf('>', start) + 1);

        expect(home).toContain(MARKUP);
        expect(home).toContain(RULE);
        expect(home).not.toContain('rel="stylesheet"');

        const emptied = home
            .split(`<div id="app" data-path="/">${MARKUP}</div>`)
            .join(ROOT_EMPTY)
            .split(`<style>${RULE}</style>`)
            .join(link);

        expect(emptied).toBe(shell);
    });

    test.each([
        ['poem/index.html', [RULE_SHARED]],
        ['story/index.html', [RULE_SHARED, RULE_STORY]],
    ])('the page %s has its styles before its script can run', async (name, rules) => {
        const page = String(await read(name));
        const [head] = page.split('</head>');

        expect(page).toContain(ROOT_EMPTY);
        expect(page).not.toContain('rel="stylesheet"');
        expect(page.split('<style>').length - 1).toBe(rules.length);

        for (const rule of rules) expect(head).toContain(`<style>${rule}</style>`);
    });

    test('the shell is left without markup', async () => {
        const shell = String(await read('shell.html'));

        expect(shell).toContain(ROOT_EMPTY);
        expect(shell).toContain('rel="stylesheet"');
    });

    test('every compressed copy unpacks to its original', async () => {
        const names = await readdir(path.join(project, 'dist'), { recursive: true });
        const copies = names.filter((name) => name.endsWith('.br'));

        expect(copies).toContain('index.html.br');
        expect(copies).toContain('shell.html.br');
        expect(copies.some((name) => name.endsWith('.js.br'))).toBe(true);
        expect(copies.some((name) => name.endsWith('.css.br'))).toBe(true);

        for (const copy of copies) {
            const original = await read(copy.slice(0, -'.br'.length));
            const unpacked = brotliDecompressSync(await read(copy));

            expect(unpacked).toEqual(original);
        }
    });
});
