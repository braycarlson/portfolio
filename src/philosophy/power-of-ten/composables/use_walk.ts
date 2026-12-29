import { computed, shallowRef, type ComputedRef } from 'vue';
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { find_place, type Place } from '../place';
import {
    end_step,
    move_step,
    pick_step,
    seek_step,
    start_walk,
    toggle_play,
    visit_place,
    type Mode,
    type WalkState,
} from '../walk';

export interface Walk {
    readonly auto: ComputedRef<boolean>;
    readonly end: () => void;
    readonly frozen: ComputedRef<boolean>;
    readonly hold: (grabbed: boolean) => void;
    readonly mode: ComputedRef<Mode>;
    readonly move: (stride: number) => void;
    readonly pick: (step: number) => void;
    readonly place: ComputedRef<Place>;
    readonly run: ComputedRef<number>;
    readonly seek: (step: number) => void;
    readonly toggle: () => void;
    readonly visit: (page: number) => void;
}

interface Track {
    readonly become: (next: WalkState) => void;
    readonly now: ComputedRef<WalkState>;
}

function use_track(): Track {
    const motion = usePreferredReducedMotion();
    const calm = computed(() => motion.value === 'reduce');
    const state = shallowRef(start_walk(find_place(location.hash.slice(1)), calm.value));
    const now = computed<WalkState>(() => ({ ...state.value, calm: calm.value }));

    function become(next: WalkState): void {
        assert(next.place.step >= 0, 'the step index is negative');

        const { page } = state.value.place;
        state.value = next;

        if (next.place.page !== page) location.hash = at(PAGES, next.place.page).id;
    }

    useEventListener('hashchange', () => {
        const wanted = find_place(location.hash.slice(1));

        if (wanted.page !== state.value.place.page) become(visit_place(now.value, wanted, true));
    });

    return { become, now };
}

export function use_walk(): Walk {
    const { become, now } = use_track();

    function end(): void {
        become(end_step(now.value));
    }

    function hold(grabbed: boolean): void {
        assert(typeof grabbed === 'boolean', 'the grabbed flag is not a boolean');

        become({ ...now.value, grabbed });
    }

    function move(stride: number): void {
        assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');

        become(move_step(now.value, stride, false));
    }

    function pick(step: number): void {
        assert(step >= 0, 'the step index is negative');

        become(pick_step(now.value, step));
    }

    function seek(step: number): void {
        assert(step >= 0, 'the step index is negative');

        become(seek_step(now.value, step));
    }

    function toggle(): void {
        become(toggle_play(now.value));
    }

    function visit(page: number): void {
        assert(page >= 0, 'the page index is negative');
        assert(page < PAGES.length, 'the page index is out of range');

        become(visit_place(now.value, { page, step: 0 }, true));
    }

    return {
        auto: computed(() => now.value.auto),
        end,
        frozen: computed(() => now.value.grabbed || now.value.mode === 'paused'),
        hold,
        mode: computed(() => now.value.mode),
        move,
        pick,
        place: computed(() => now.value.place),
        run: computed(() => now.value.run),
        seek,
        toggle,
        visit,
    };
}
