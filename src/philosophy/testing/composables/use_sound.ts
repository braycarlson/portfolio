import { onUnmounted, watch, type ComputedRef, type Ref } from 'vue';
import { useDocumentVisibility, useEventListener } from '@vueuse/core';
import { assert } from '@/assert';
import { use_sound_choice } from '@/philosophy/composables/use_sound_choice';
import { is_sound_switch } from '@/philosophy/sound_switch';
import type { Page } from '../content';
import type { Place } from '../place';
import { Speaker } from '../sound/speaker';

const GESTURES = Object.freeze(['click', 'keydown', 'pointerup', 'touchend'] as const);

export interface Trip {
    readonly has_picture: () => boolean;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly place: Readonly<Ref<Place>>;
}

export function use_sound({ has_picture, page, page_after, place }: Trip): Speaker {
    assert(typeof has_picture === 'function', 'the has_picture callback is not a function');
    assert(page.value.steps.length > 0, 'the page has no steps');
    assert(page_after.value !== page.value, 'the next page is the same as the current page');
    assert(place.value.step >= 0, 'the step index is negative');

    const visibility = useDocumentVisibility();
    const wanted = use_sound_choice();
    const speaker = new Speaker({ create_context, read_pages, wanted });

    function read_pages(): readonly string[] {
        return [page.value.id, ...(page_after.value ? [page_after.value.id] : [])];
    }

    useEventListener(window, [...GESTURES], (event: Event) => {
        if (!wanted.value) return;

        if (speaker.on.value) {
            void speaker.wake();

            return;
        }

        if (is_sound_switch(event)) return;
        if (has_picture()) void speaker.start(false);
    });

    watch(place, () => { speaker.move(); });

    watch(visibility, (seen) => {
        if (!speaker.on.value) return;

        if (seen === 'hidden') speaker.rest();
        else void speaker.wake();
    });

    onUnmounted(() => { speaker.close(); });

    return speaker;
}

function create_context(): AudioContext {
    return new AudioContext({ 'latencyHint': 'interactive' });
}
