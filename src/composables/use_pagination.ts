import { computed, isRef, ref, type ComputedRef, type Ref } from 'vue';
import { assert } from '@/utils/assert';

export function use_pagination<T>(
    source: ComputedRef<T[]> | Ref<T[]>,
    size: number,
): {
    page: ComputedRef<T[]>;
    page_current: Ref<number>;
    page_numbers: ComputedRef<number[]>;
    pages_total: ComputedRef<number>;
} {
    assert(isRef(source), 'use_pagination requires a ref as its source');
    assert(size > 0, `use_pagination requires a positive page size, received: ${size}`);

    const page_current = ref(1);

    const pages_total = computed(() =>
        Math.ceil(source.value.length / size)
    );

    const page = computed(() => {
        const start = (page_current.value - 1) * size;
        return source.value.slice(start, start + size);
    });

    const page_numbers = computed(() => {
        const total = pages_total.value;
        const current = page_current.value;

        if (total <= 7) {
            const pages: number[] = [];
            for (let index = 1; index <= total; index++) pages.push(index);
            return pages;
        }

        const pages: number[] = [1];

        if (current > 3) pages.push(-1);

        const start = Math.max(2, current - 1);
        const end = Math.min(total - 1, current + 1);
        for (let index = start; index <= end; index++) pages.push(index);

        if (current < total - 2) pages.push(-2);
        pages.push(total);

        return pages;
    });

    return { page, page_current, page_numbers, pages_total };
}
