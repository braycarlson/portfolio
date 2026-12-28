import { computed, onMounted, ref, shallowRef } from 'vue';
import type { Repo } from '@/types/github';
import { assert } from '@/assert';

interface CacheEntry {
    data: Repo[];
    timestamp: number;
}

interface GithubStats {
    forks: number;
    repos: number;
    stars: number;
}

const CACHE_KEY = 'github_repos';
const CACHE_TTL_MS = 1000 * 60 * 15;
const PAGES_MAX = 20;
const PER_PAGE = 100;
const REPOS_URL = 'https://api.github.com/users/braycarlson/repos';

const repos = shallowRef<Repo[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const fetched = ref(false);

const stats = computed<GithubStats>(() => {
    const owned = repos.value.filter((repo) => !repo.fork);

    return {
        forks: owned.reduce((sum, repo) => sum + repo.forks_count, 0),
        repos: owned.length,
        stars: owned.reduce((sum, repo) => sum + repo.stargazers_count, 0),
    };
});

async function fetch_repos(): Promise<Repo[]> {
    const all: Repo[] = [];

    for (let page = 1; page <= PAGES_MAX; page++) {
        const query = `per_page=${PER_PAGE}&page=${page}&sort=updated`;
        const response = await fetch(`${REPOS_URL}?${query}`);

        if (!response.ok) {
            throw new Error(`GitHub API returned ${response.status}`);
        }

        const data: unknown = await response.json();

        if (!is_repo_array(data)) {
            throw new Error('GitHub API returned an unexpected response shape');
        }

        if (data.length === 0) break;

        all.push(...data.map(to_repo));

        if (data.length < PER_PAGE) break;
    }

    return all;
}

function is_repo_array(value: unknown): value is Repo[] {
    assert(value !== undefined, 'is_repo_array received no value');

    if (!Array.isArray(value)) return false;
    if (value.length === 0) return true;

    const first = value[0];

    return (
        typeof first === 'object' &&
        first !== null &&
        typeof first.name === 'string' &&
        typeof first.html_url === 'string'
    );
}

function is_valid_entry(value: unknown): value is CacheEntry {
    assert(value !== undefined, 'is_valid_entry received no value');

    if (typeof value !== 'object') return false;
    if (value === null) return false;

    const candidate = value as Record<string, unknown>;

    if (typeof candidate.timestamp !== 'number') return false;
    if (!Array.isArray(candidate.data)) return false;

    return true;
}

async function load_repos(): Promise<void> {
    if (fetched.value) return;
    fetched.value = true;

    const cached = read_cache();

    if (cached) {
        repos.value = cached.data;
        loading.value = false;

        if (Date.now() - cached.timestamp <= CACHE_TTL_MS) return;
    }

    try {
        repos.value = await fetch_repos();
        error.value = null;
        write_cache(repos.value);
    } catch (caught) {
        console.error('Failed to fetch repos:', caught);
        if (!cached) error.value = 'Failed to load repositories.';
    } finally {
        loading.value = false;
    }
}

function read_cache(): CacheEntry | null {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;

        const parsed: unknown = JSON.parse(raw);
        if (!is_valid_entry(parsed)) return null;

        return parsed;
    } catch (caught) {
        console.warn('Failed to read the repository cache:', caught);
        return null;
    }
}

function to_repo(repo: Repo): Repo {
    assert(repo.name.length > 0, 'to_repo received a repository without a name');

    return {
        archived: repo.archived,
        created_at: repo.created_at,
        description: repo.description,
        fork: repo.fork,
        forks_count: repo.forks_count,
        html_url: repo.html_url,
        language: repo.language,
        license: repo.license ? { spdx_id: repo.license.spdx_id } : null,
        name: repo.name,
        open_issues_count: repo.open_issues_count,
        size: repo.size,
        stargazers_count: repo.stargazers_count,
        updated_at: repo.updated_at,
    };
}

function write_cache(data: Repo[]): void {
    assert(Array.isArray(data), 'write_cache received something other than a list');

    try {
        const entry: CacheEntry = { data, timestamp: Date.now() };
        localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
    } catch (caught) {
        // Storage full or unavailable
        console.warn('Failed to write the repository cache:', caught);
    }
}

export function use_github_repo(): {
    error: typeof error;
    loading: typeof loading;
    repos: typeof repos;
    stats: typeof stats;
} {
    onMounted(load_repos);

    return { error, loading, repos, stats };
}
