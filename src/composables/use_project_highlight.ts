import { readonly, ref, shallowRef } from 'vue';
import { assert } from '@/utils/assert';

const HIGHLIGHT_DURATION_MS = 2000;

const highlighted = ref<string | null>(null);
const timer = shallowRef<ReturnType<typeof setTimeout> | null>(null);

function highlight(name: string): void {
    assert(name.length > 0, 'highlight received an empty project name');

    if (timer.value) clearTimeout(timer.value);

    highlighted.value = name;

    timer.value = setTimeout(() => {
        highlighted.value = null;
        timer.value = null;
    }, HIGHLIGHT_DURATION_MS);
}

function clear(): void {
    if (timer.value) clearTimeout(timer.value);
    highlighted.value = null;
    timer.value = null;
}

export function use_project_highlight(): {
    clear: typeof clear;
    highlight: typeof highlight;
    highlighted: Readonly<typeof highlighted>;
} {
    return { clear, highlight, highlighted: readonly(highlighted) };
}
