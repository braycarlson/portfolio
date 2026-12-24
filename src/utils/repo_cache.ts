import type { Repo } from '@/types/github';
import { assert } from '@/utils/assert';

const CACHE_KEY = 'github_repos';
const CACHE_TTL_MS = 1000 * 60 * 15;

interface CacheEntry {
    data: Repo[];
    timestamp: number;
}

function is_available(): boolean {
    try {
        const key = '__storage_test__';
        localStorage.setItem(key, key);
        localStorage.removeItem(key);
        return true;
    } catch (caught) {
        console.warn('Local storage is unavailable:', caught);
        return false;
    }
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

const available = is_available();

export function read_cache(): Repo[] | null {
    if (!available) return null;

    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;

        const parsed: unknown = JSON.parse(raw);
        if (!is_valid_entry(parsed)) return null;
        if (Date.now() - parsed.timestamp > CACHE_TTL_MS) return null;

        return parsed.data;
    } catch (caught) {
        console.warn('Failed to read the repository cache:', caught);
        return null;
    }
}

export function write_cache(data: Repo[]): void {
    assert(Array.isArray(data), 'write_cache received something other than a list');

    if (!available) return;

    try {
        const entry: CacheEntry = { data, timestamp: Date.now() };
        localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
    } catch (caught) {
        // Storage full or unavailable
        console.warn('Failed to write the repository cache:', caught);
    }
}
