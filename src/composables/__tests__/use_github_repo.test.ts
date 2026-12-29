import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import type { Repo } from '@/types/github';
import { assert } from '@/assert';
import { close_browser, type FakeStorage, open_browser, visit } from './browser';

const KEY = 'github_repos';
const MINUTE_MS = 60_000;
const PER_PAGE = 100;

function create_answers(count: number): Record<string, unknown>[] {
    assert(count >= 0, `create_answers received a negative count: ${count}`);

    return Array.from({ length: count }, (_, index) => ({
        archived: index % 7 === 0,
        created_at: '2024-01-02T03:04:05Z',
        default_branch: 'main',
        description: `Project number ${index}`,
        fork: index % 5 === 0,
        forks_count: index,
        full_name: `someone/project-${index}`,
        html_url: `https://github.com/someone/project-${index}`,
        language: 'Zig',
        license: index % 2 === 0 ? { key: 'mit', name: 'MIT License', spdx_id: 'MIT' } : null,
        name: `project-${index}`,
        open_issues_count: 3,
        owner: { avatar_url: 'https://example.com/a.png', id: 1, login: 'someone' },
        size: 120,
        stargazers_count: index * 2,
        topics: ['zig'],
        updated_at: '2026-01-02T03:04:05Z',
        watchers_count: index * 2,
    }));
}

function create_refusal(): Response {
    return new Response('rate limited', { status: 403 });
}

function find_names(repos: readonly Repo[]): string[] {
    assert(Array.isArray(repos), 'find_names requires a list');

    return repos.map((repo) => repo.name);
}

async function open_page() {
    Reflect.deleteProperty(require.cache, require.resolve('../use_github_repo'));
    const { use_github_repo } = await import('../use_github_repo');

    return visit(use_github_repo).state;
}

function refuse_storage(): never {
    throw new Error('storage is blocked');
}

function store(storage: FakeStorage, name: string, age_ms: number): void {
    assert(storage.getItem(KEY) === null, 'the storage already contains a copy');
    assert(name.length > 0, 'the repository name is empty');
    assert(age_ms >= 0, 'the age of the copy is negative');

    const data = create_answers(1).map((repo) => ({ ...repo, name }));

    storage.setItem(KEY, JSON.stringify({ data, timestamp: Date.now() - age_ms }));
}

afterEach(() => {
    close_browser();
});

describe('use_github_repo', () => {
    test('a second visit uses the stored copy and sends no request', async () => {
        const source = create_answers(66);
        const { requests } = open_browser([Response.json(source)]);
        const first = await open_page();
        await Bun.sleep(0);

        const owned = source.filter((repo) => !repo.fork);
        const stars = owned.reduce((sum, repo) => sum + Number(repo.stargazers_count), 0);

        expect(first.stats.value.repos).toBe(owned.length);
        expect(first.stats.value.stars).toBe(stars);
        expect(first.loading.value).toBe(false);

        const second = await open_page();

        expect(second.repos.value).not.toBe(first.repos.value);
        expect(second.repos.value).toEqual(first.repos.value);
        expect(second.stats.value).toEqual(first.stats.value);
        expect(second.loading.value).toBe(false);
        expect(requests).toHaveLength(1);
    });

    test('the stored copy does not contain unused fields', async () => {
        const source = create_answers(66);
        const { storage } = open_browser([Response.json(source)]);
        await open_page();
        await Bun.sleep(0);

        const entry = storage.getItem(KEY) ?? '';

        expect(entry).toContain('project-65');
        expect(entry).not.toContain('avatar_url');
        expect(entry.length).toBeLessThan(JSON.stringify(source).length * 0.7);
    });

    test('all pages of a long list are loaded', async () => {
        const source = create_answers(PER_PAGE + 1);

        const { requests } = open_browser([
            Response.json(source.slice(0, PER_PAGE)),
            Response.json(source.slice(PER_PAGE)),
        ]);

        const page = await open_page();
        await Bun.sleep(0);

        expect(page.repos.value).toHaveLength(PER_PAGE + 1);
        expect(requests).toHaveLength(2);
    });

    test('an old copy is shown until the response arrives', async () => {
        const { storage } = open_browser([Response.json(create_answers(1))]);
        store(storage, 'old', 16 * MINUTE_MS);

        const page = await open_page();

        expect(find_names(page.repos.value)).toEqual(['old']);
        expect(page.loading.value).toBe(false);

        await Bun.sleep(0);

        expect(find_names(page.repos.value)).toEqual(['project-0']);
        expect(storage.getItem(KEY)).toContain('project-0');
    });

    test('a copy younger than 15 minutes is used without a request', async () => {
        const { requests, storage } = open_browser([]);
        store(storage, 'recent', 14 * MINUTE_MS);

        const page = await open_page();
        await Bun.sleep(0);

        expect(find_names(page.repos.value)).toEqual(['recent']);
        expect(requests).toHaveLength(0);
    });

    test('an old copy is still shown when the request fails', async () => {
        const report = spyOn(console, 'error').mockImplementation(() => {});
        const { requests, storage } = open_browser([create_refusal()]);
        store(storage, 'old', 24 * 60 * MINUTE_MS);

        const page = await open_page();
        await Bun.sleep(0);

        expect(find_names(page.repos.value)).toEqual(['old']);
        expect(page.error.value).toBeNull();
        expect(requests).toHaveLength(1);
        expect(report).toHaveBeenCalledTimes(1);
    });

    test('a failed request without a stored copy sets the error', async () => {
        const report = spyOn(console, 'error').mockImplementation(() => {});
        const { storage } = open_browser([create_refusal()]);
        const page = await open_page();
        await Bun.sleep(0);

        expect(page.error.value).toBe('Failed to load repositories.');
        expect(page.loading.value).toBe(false);
        expect(storage.getItem(KEY)).toBeNull();
        expect(report).toHaveBeenCalledTimes(1);
    });

    test.each(['{', 'null', '[]', '{"data":{},"timestamp":1}', '{"data":[]}'])(
        'an invalid copy is replaced: %s',
        async (entry) => {
            spyOn(console, 'warn').mockImplementation(() => {});

            const { storage } = open_browser([Response.json(create_answers(3))]);
            storage.setItem(KEY, entry);

            const page = await open_page();
            await Bun.sleep(0);

            expect(page.repos.value).toHaveLength(3);
            expect(storage.getItem(KEY)).toContain('project-2');
        },
    );

    test('the repositories are loaded when the storage is blocked', async () => {
        spyOn(console, 'warn').mockImplementation(() => {});

        const { storage } = open_browser([Response.json(create_answers(3))]);
        spyOn(storage, 'getItem').mockImplementation(refuse_storage);
        spyOn(storage, 'setItem').mockImplementation(refuse_storage);

        const page = await open_page();
        await Bun.sleep(0);

        expect(page.repos.value).toHaveLength(3);
        expect(page.error.value).toBeNull();
    });
});
