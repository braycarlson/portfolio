import { ref, onMounted, onUnmounted, type Ref } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { assert } from '@/utils/assert';

const MOBILE_BREAKPOINT = '(max-width: 768px)';

export function use_scroll_reveal(
    margin = '-150px',
    duration_ms = 1200,
): {
    element: Ref<Element | null>;
    settled: Ref<boolean>;
    visible: Ref<boolean>;
} {
    assert(margin.length > 0, 'use_scroll_reveal received an empty margin');

    assert(
        duration_ms > 0,
        `use_scroll_reveal requires a positive duration, received: ${duration_ms}`,
    );

    const element = ref<Element | null>(null);
    const visible = ref(false);
    const settled = ref(false);
    const is_mobile = useMediaQuery(MOBILE_BREAKPOINT);
    let observer: IntersectionObserver | null = null;

    onMounted(() => {
        if (is_mobile.value) {
            visible.value = true;
            settled.value = true;
            return;
        }

        if (!element.value) return;

        observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (!entry) return;

                if (entry.isIntersecting) {
                    visible.value = true;

                    setTimeout(() => {
                        settled.value = true;
                    }, duration_ms);

                    observer?.disconnect();
                }
            },
            {
                'rootMargin': `0px 0px ${margin} 0px`,
                threshold: 0,
            },
        );

        observer.observe(element.value);
    });

    onUnmounted(() => {
        observer?.disconnect();
    });

    return { element, settled, visible };
}
