import { afterEach, describe, expect, spyOn, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { find_files, prefetch_pages } from '@/prefetch';

const FILES = Object.freeze([
    '/assets/letters-3.woff2',
    '/assets/shared-2.js',
    '/assets/story-1.js',
]);

const PAGE = [
    '<!doctype html>',
    '<link rel="icon" href="/favicon.svg" />',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader">',
    '<script type="module" crossorigin src="/assets/story-1.js"></script>',
    '<link rel="modulepreload" crossorigin href="/assets/shared-2.js">',
    '<style>@font-face{src:url(/assets/letters-3.woff2)format("woff2")}</style>',
    '<style>.a{background:url(/assets/letters-3.woff2)}</style>',
    '<style>.b{background:url(data:image/png;base64,AA)}</style>',
].join('\n');

const PLAIN = '<!doctype html><p>A page without files.</p>';

class FakeSite {
    public readonly asked: string[] = [];
    private readonly pages: Readonly<Record<string, string>>;

    constructor(pages: Readonly<Record<string, string>>) {
        assert(Object.keys(pages).length > 0, 'the site has no pages');

        this.pages = pages;

        spyOn(globalThis, 'fetch').mockImplementation(
            ((address: string) => this.answer(address)) as never,
        );
    }

    private async answer(address: string): Promise<Response> {
        assert(address.startsWith('/'), 'the address belongs to a different site');

        this.asked.push(address);
        await Bun.sleep(1);

        const text = this.pages[address] ?? 'a file';

        return new Response(text, { status: text.length > 0 ? 200 : 404 });
    }
}

describe('find_files', () => {
    test('returns each file of this site once', () => {
        expect([...find_files(PAGE)].sort()).toEqual(FILES);
    });

    test('returns an empty list for a page without files', () => {
        expect(find_files(PLAIN)).toEqual([]);
    });

    test('throws an error for an empty page', () => {
        expect(() => find_files('')).toThrow('the page is empty');
    });
});

describe('prefetch_pages', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    test('loads the pages in order with their files', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE, '/two/': PLAIN });
        await prefetch_pages(['/one/', '/two/']);

        expect(asked).toHaveLength(FILES.length + 2);
        expect(asked.at(0)).toBe('/one/');
        expect(asked.slice(1, -1).sort()).toEqual(FILES);
        expect(asked.at(-1)).toBe('/two/');
    });

    test('loads no pages when the browser is set to save data', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE });
        vi.stubGlobal('navigator', { connection: { 'saveData': true } });
        await prefetch_pages(['/one/']);

        expect(asked).toEqual([]);
    });

    test('stops at a page that does not exist', async () => {
        const { asked } = new FakeSite({ '/one/': '', '/two/': PAGE });
        await expect(prefetch_pages(['/one/', '/two/'])).rejects.toThrow('/one/ returned 404');

        expect(asked).toEqual(['/one/']);
    });

    test('throws an error for a page of a different site', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE });
        const far = prefetch_pages(['https://example.com/']);
        await expect(far).rejects.toThrow('a page path does not start with a slash');

        expect(asked).toEqual([]);
    });
});
