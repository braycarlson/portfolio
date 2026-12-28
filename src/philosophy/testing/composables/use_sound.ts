import { onUnmounted, watch, type ComputedRef, type Ref } from 'vue';
import { useDocumentVisibility, useEventListener, useStorage } from '@vueuse/core';
import { assert } from '@/assert';
import type { Page } from '../content';
import type { Place } from '../place';
import { Speaker } from '../sound/speaker';

const GESTURES = Object.freeze(['click', 'keydown', 'pointerup', 'touchend'] as const);
const WANTED = 'testing-sound';

export interface Trip {
    readonly has_picture: () => boolean;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly place: Readonly<Ref<Place>>;
}

export function use_sound({ has_picture, page, page_after, place }: Trip): Speaker {
    assert(typeof has_picture === 'function', 'the page has a picture or it is plain');
    assert(page.value.steps.length > 0, 'a page has at least one step');
    assert(page_after.value !== page.value, 'a page leads to another page');
    assert(place.value.step >= 0, 'the steps are counted from zero');

    const visibility = useDocumentVisibility();
    const wanted = useStorage(WANTED, false, undefined, { 'writeDefaults': false });
    const speaker = new Speaker({ create_context, read_pages, wanted });

    function read_pages(): readonly string[] {
        return [page.value.id, ...(page_after.value ? [page_after.value.id] : [])];
    }

    useEventListener([...GESTURES], ({ target }: Event) => {
        if (!wanted.value) return;

        if (speaker.on.value) {
            void speaker.wake();

            return;
        }

        const mine = target instanceof Element && target.closest('[data-sound]') !== null;

        if (mine) return;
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
