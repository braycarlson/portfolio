import { computed, readonly, shallowRef, type ComputedRef, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PAGES, type Page } from '../content';
import { find_place, move_place, type Place } from '../place';
import { use_keys, use_swipe, use_wheel } from './use_gestures';

export interface Walk {
    readonly go: (page: number, step: number) => void;
    readonly move: (stride: number) => void;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly place: Readonly<Ref<Place>>;
}

export function use_walk(): Walk {
    const place = shallowRef<Place>(find_place(location.hash.slice(1)));
    const page = computed(() => at(PAGES, place.value.page));
    const page_after = computed(() => PAGES[place.value.page + 1] ?? null);

    function go(wanted: number, step: number): void {
        assert(wanted < PAGES.length, 'there is no such page');
        assert(step < at(PAGES, wanted).steps.length, 'the page has no such step');

        const moved = wanted !== place.value.page;
        place.value = { page: wanted, step };

        if (moved) history.pushState(null, '', `#${at(PAGES, wanted).id}`);
    }

    function move(stride: number): void {
        assert(Math.abs(stride) === 1, 'a move is one step forward or back');

        const wanted = move_place(place.value, stride);
        go(wanted.page, wanted.step);
    }

    useEventListener('popstate', () => {
        place.value = find_place(location.hash.slice(1));
    });

    use_keys(move);
    use_swipe(move);
    use_wheel(move);

    return { go, move, page, page_after, place: readonly(place) };
}
