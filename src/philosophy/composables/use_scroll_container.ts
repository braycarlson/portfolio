import type { Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { assert } from '@/assert';

const GESTURES = Object.freeze(['keydown', 'touchend', 'touchstart', 'wheel'] as const);
const KEYS_ACROSS = Object.freeze(['ArrowLeft', 'ArrowRight']);
const ROUNDING = 1;

export function use_scroll_container(container: Readonly<Ref<HTMLElement | null>>): void {
    assert(container !== null, 'there is nothing to scroll');

    function hold(event: Event): void {
        const { value } = container;
        assert(event.type.length > 0, 'a gesture has a name');
        assert(value !== null, 'the container is not on the page');

        const across = 'key' in event && KEYS_ACROSS.includes(String(event.key));
        const held = value.scrollHeight > value.clientHeight + ROUNDING && !across;

        if (held) event.stopPropagation();
    }

    useEventListener(container, [...GESTURES], hold, { passive: true });
}
