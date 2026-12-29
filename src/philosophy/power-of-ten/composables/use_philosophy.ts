import { computed, type ComputedRef, type Ref } from 'vue';
import { assert } from '@/assert';
import {
    use_keys,
    use_press,
    use_swipe,
    use_wheel,
} from '@/philosophy/composables/use_gestures';
import { use_title } from '@/philosophy/composables/use_title';
import { at } from '@/philosophy/engine/vector';
import { find_next, type Next } from '@/philosophy/outline';
import { POWER_OF_TEN } from '@/philosophy/stories';
import { PAGES, SCENES, type Page, type PageStep } from '../content';
import { use_walk, type Walk } from './use_walk';

export interface Philosophy extends Walk {
    readonly go_on: () => void;
    readonly next: ComputedRef<Next>;
    readonly page: ComputedRef<Page>;
    readonly step_now: ComputedRef<PageStep>;
}

export function use_philosophy(plain: Readonly<Ref<boolean>>): Philosophy {
    assert(typeof plain.value === 'boolean', 'the page has pictures or only words');

    const walk = use_walk();
    const next = computed(() => find_next(SCENES, walk.place.value.page, POWER_OF_TEN));
    const page = computed(() => at(PAGES, walk.place.value.page));
    const step_now = computed(() => at(page.value.steps, walk.place.value.step));
    const surface = computed(() => (plain.value ? null : window));

    function go_on(): void {
        walk.move(1);
    }

    function press_space(): void {
        if (page.value.kind === 'rule') {
            walk.toggle();
        } else {
            go_on();
        }
    }

    use_keys(surface, walk.move);
    use_press(surface, go_on, ['Enter']);
    use_press(surface, press_space, [' ']);
    use_swipe(surface, walk.move);
    use_title(page, POWER_OF_TEN);
    use_wheel(surface, walk.move);

    return { ...walk, go_on, next, page, step_now };
}
