import { computed, readonly, shallowRef, type ComputedRef, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { assert } from '@/assert';
import { use_keys, use_swipe, use_wheel } from '@/philosophy/composables/use_gestures';
import { at } from '@/philosophy/engine/vector';
import { PAGES, type Page } from '../content';
import { find_place, move_place, type Place } from '../place';

export interface Walk {
    readonly go: (page: number, step: number) => void;
    readonly move: (stride: number) => void;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly place: Readonly<Ref<Place>>;
}

export function use_walk(plain: Readonly<Ref<boolean>>): Walk {
    assert(typeof plain.value === 'boolean', 'the plain flag is not a boolean');

    const place = shallowRef<Place>(find_place(location.hash.slice(1)));
    const page = computed(() => at(PAGES, place.value.page));
    const page_after = computed(() => PAGES[place.value.page + 1] ?? null);
    const surface = computed(() => (plain.value ? null : window));

    function go(wanted: number, step: number): void {
        assert(wanted < PAGES.length, 'the page index is out of range');
        assert(step < at(PAGES, wanted).steps.length, 'the step index is out of range');

        const moved = wanted !== place.value.page;
        place.value = { page: wanted, step };

        if (moved) history.pushState(null, '', `#${at(PAGES, wanted).id}`);
    }

    function move(stride: number): void {
        assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');

        const wanted = move_place(place.value, stride);
        go(wanted.page, wanted.step);
    }

    useEventListener('popstate', () => {
        place.value = find_place(location.hash.slice(1));
    });

    use_keys(surface, move);
    use_swipe(surface, move);
    use_wheel(surface, move);

    return { go, move, page, page_after, place: readonly(place) };
}
