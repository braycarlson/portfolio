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

const PLAIN = '<!doctype html><p>There is nothing else.</p>';

class FakeSite {
    public readonly asked: string[] = [];
    private readonly pages: Readonly<Record<string, string>>;

    constructor(pages: Readonly<Record<string, string>>) {
        assert(Object.keys(pages).length > 0, 'the site has no page');

        this.pages = pages;

        spyOn(globalThis, 'fetch').mockImplementation(
            ((address: string) => this.answer(address)) as never,
        );
    }

    private async answer(address: string): Promise<Response> {
        assert(address.startsWith('/'), 'the page of another site is asked for');

        this.asked.push(address);
        await Bun.sleep(1);

        const text = this.pages[address] ?? 'a file';

        return new Response(text, { status: text.length > 0 ? 200 : 404 });
    }
}

describe('the files that a page names', () => {
    test('are those of this site, each of them once', () => {
        expect([...find_files(PAGE)].sort()).toEqual(FILES);
    });

    test('are none when a page names none', () => {
        expect(find_files(PLAIN)).toEqual([]);
    });

    test('are not the files of a page that nobody wrote', () => {
        expect(() => find_files('')).toThrow('the page is empty');
    });
});

describe('prefetching', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    test('takes one page after the other with its files', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE, '/two/': PLAIN });
        await prefetch_pages(['/one/', '/two/']);

        expect(asked).toHaveLength(FILES.length + 2);
        expect(asked.at(0)).toBe('/one/');
        expect(asked.slice(1, -1).sort()).toEqual(FILES);
        expect(asked.at(-1)).toBe('/two/');
    });

    test('leaves the data of a visitor alone who saves it', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE });
        vi.stubGlobal('navigator', { connection: { 'saveData': true } });
        await prefetch_pages(['/one/']);

        expect(asked).toEqual([]);
    });

    test('stops at a page that is not there', async () => {
        const { asked } = new FakeSite({ '/one/': '', '/two/': PAGE });
        await expect(prefetch_pages(['/one/', '/two/'])).rejects.toThrow('/one/ answered 404');

        expect(asked).toEqual(['/one/']);
    });

    test('is only for pages of this site', async () => {
        const { asked } = new FakeSite({ '/one/': PAGE });
        const far = prefetch_pages(['https://example.com/']);
        await expect(far).rejects.toThrow('a page of this site begins with a slash');

        expect(asked).toEqual([]);
    });
});
