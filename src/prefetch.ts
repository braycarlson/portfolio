import { assert } from '@/assert';

const ASSETS = '/assets/';
const FILES_MOST = 40;

const MARKS: readonly (readonly [string, string])[] = Object.freeze([
    ['href="', '"'],
    ['src="', '"'],
    ['url(', ')'],
]);

interface Connection {
    readonly saveData?: boolean;
}

export function find_files(page: string): readonly string[] {
    assert(page.length > 0, 'the page is empty');

    const names = MARKS.flatMap(([start, end]) => (
        page.split(start).slice(1).map((rest) => rest.slice(0, rest.indexOf(end)))
    ));

    const files = [...new Set(names.filter((name) => name.startsWith(ASSETS)))];
    assert(files.length <= FILES_MOST, `the page names too many files: ${files.length}`);

    return files;
}

export async function prefetch_pages(pages: readonly string[]): Promise<void> {
    assert(pages.length > 0, 'there is no page to prefetch');
    assert(pages.every((page) => page.startsWith('/')), 'a page of this site begins with a slash');

    if (saves_data()) return;

    for (const page of pages) {
        const files = find_files(await prefetch(page));
        await Promise.all(files.map(prefetch));
    }
}

async function prefetch(address: string): Promise<string> {
    assert(address.startsWith('/'), 'only files of this site are prefetched');

    const answer = await fetch(address, { priority: 'low' });

    if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);

    return answer.text();
}

function saves_data(): boolean {
    const { connection } = navigator as { connection?: Connection };

    return connection?.saveData === true;
}
