import { ref, computed, onMounted, type ComputedRef, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';

const SCROLL_THRESHOLD = 20;

const scroll_y = ref(0);
const document_height = ref(0);
const client_height = ref(0);

const bound = ref(false);

function bind(): void {
    if (bound.value) return;
    bound.value = true;

    useEventListener(window, 'scroll', () => {
        scroll_y.value = document.documentElement.scrollTop;
        document_height.value = document.documentElement.scrollHeight;
        client_height.value = document.documentElement.clientHeight;
    }, { passive: true });

    onMounted(() => {
        scroll_y.value = document.documentElement.scrollTop;
        document_height.value = document.documentElement.scrollHeight;
        client_height.value = document.documentElement.clientHeight;
    });
}

const scrolled = computed(() => scroll_y.value > SCROLL_THRESHOLD);

const progress = computed(() => {
    const scrollable = document_height.value - client_height.value;

    if (scrollable <= 0) return 0;

    return scroll_y.value / scrollable;
});

export function use_scroll_state(): {
    progress: ComputedRef<number>;
    scroll_y: Ref<number>;
    scrolled: ComputedRef<boolean>;
} {
    bind();
    return { progress, scroll_y, scrolled };
}
