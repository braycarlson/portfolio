import { computed, watchEffect, type ComputedRef, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES, type Page, type PageStep } from '../content';
import { move_place, type Place } from '../place';
import { use_walk, type Walk } from './use_walk';

export interface Philosophy extends Walk {
    readonly name_after: ComputedRef<string>;
    readonly name_before: ComputedRef<string>;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly step_now: ComputedRef<PageStep>;
}

function find_name(place: Place, stride: number): string {
    assert(place.step >= 0, 'the steps are counted from zero');
    assert(Math.abs(stride) === 1, 'a name is asked for one step forward or back');

    const beside = move_place(place, stride);

    if (!beside) return '';

    const { name, steps } = at(PAGES, beside.page);

    return beside.page === place.page ? at(steps, beside.step).name : name;
}

function find_stride(event: KeyboardEvent): number {
    assert(event instanceof KeyboardEvent, 'only a key can be pressed');

    const { key } = event;

    if (is_modified(event)) return 0;
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(key)) return 1;
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(key)) return -1;

    return 0;
}

function is_modified(event: KeyboardEvent): boolean {
    assert(event instanceof KeyboardEvent, 'only a key can be pressed');

    return [event.altKey, event.ctrlKey, event.metaKey, event.shiftKey].includes(true);
}

function is_toggle(event: KeyboardEvent): boolean {
    assert(event instanceof KeyboardEvent, 'only a key can be pressed');

    const { key, repeat, target } = event;

    if (key !== ' ') return false;
    if (target instanceof HTMLButtonElement) return false;

    return ![is_modified(event), repeat].includes(true);
}

export function use_philosophy(plain: Readonly<Ref<boolean>>): Philosophy {
    assert(typeof plain.value === 'boolean', 'the page has pictures or only words');

    const walk = use_walk();
    const name_after = computed(() => find_name(walk.place.value, 1));
    const name_before = computed(() => find_name(walk.place.value, -1));
    const page = computed(() => at(PAGES, walk.place.value.page));
    const page_after = computed(() => PAGES[walk.place.value.page + 1] ?? null);
    const step_now = computed(() => at(page.value.steps, walk.place.value.step));
    const surface = computed(() => (plain.value ? null : window));

    useEventListener(surface, 'keydown', (event: KeyboardEvent) => {
        const stride = find_stride(event);

        if (stride !== 0) {
            event.preventDefault();
            walk.move(stride, false);

            return;
        }

        if (page.value.kind !== 'rule') return;
        if (!is_toggle(event)) return;

        event.preventDefault();
        walk.toggle();
    });

    watchEffect(() => {
        const { kind, name } = page.value;
        document.title = kind === 'opening' ? name : `${name}, The Power of Ten`;
    });

    return { ...walk, name_after, name_before, page, page_after, step_now };
}
