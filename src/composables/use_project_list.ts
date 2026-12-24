import { computed, ref, type ComputedRef, type Ref } from 'vue';
import type { Repo } from '@/types/github';
import { use_github_repo } from '@/composables/use_github_repo';
import { use_pagination } from '@/composables/use_pagination';
import { HIDDEN, PINNED, SORT_ORDER } from '@/data/project';
import { assert } from '@/utils/assert';

const PAGE_SIZE = 6;
const FEATURED_COUNT = 4;

interface ProjectList {
    active: Ref<Repo | null>;
    active_index: ComputedRef<number>;
    all: ComputedRef<Repo[]>;
    error: Ref<string | null>;
    featured: ComputedRef<Repo[]>;
    loading: Ref<boolean>;
    navigate: (direction: number) => void;
    page: ComputedRef<Repo[]>;
    page_current: Ref<number>;
    page_numbers: ComputedRef<number[]>;
    pages_total: ComputedRef<number>;
}

function sort_index(name: string): number {
    assert(name.length > 0, 'sort_index received an empty project name');

    const index = SORT_ORDER.indexOf(name);
    return index >= 0 ? index : SORT_ORDER.length;
}

export function use_project_list(): ProjectList {
    const { error, loading, repos } = use_github_repo();
    const active = ref<Repo | null>(null);

    const filtered = computed(() =>
        repos.value.filter((repo) => !repo.fork && !HIDDEN.includes(repo.name))
    );

    const featured = computed(() => {
        const pinned = PINNED
            .map((name) => filtered.value.find((repo) => repo.name === name))
            .filter(Boolean) as Repo[];

        if (pinned.length >= FEATURED_COUNT) return pinned;

        const remaining = filtered.value
            .filter((repo) => !PINNED.includes(repo.name))
            .sort((left, right) => right.stargazers_count - left.stargazers_count);

        return [...pinned, ...remaining].slice(0, FEATURED_COUNT);
    });

    const rest = computed(() =>
        filtered.value
            .filter((repo) => !featured.value.includes(repo))
            .sort((left, right) => {
                const left_index = sort_index(left.name);
                const right_index = sort_index(right.name);

                if (left_index !== right_index) return left_index - right_index;

                return new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime();
            })
    );

    const all = computed(() => [...featured.value, ...rest.value]);

    const active_index = computed(() => {
        if (!active.value) return -1;
        return all.value.findIndex((repo) => repo.name === active.value!.name);
    });

    function navigate(direction: number): void {
        assert(Math.abs(direction) === 1, `navigate received a bad direction: ${direction}`);

        const next = active_index.value + direction;
        const repo = all.value[next];

        if (next < 0) return;
        if (next >= all.value.length) return;
        if (repo) active.value = repo;
    }

    const { page, page_current, page_numbers, pages_total } = use_pagination(rest, PAGE_SIZE);

    return {
        active,
        active_index,
        all,
        error,
        featured,
        loading,
        navigate,
        page,
        page_current,
        page_numbers,
        pages_total,
    };
}
