import { computed, shallowRef, type ComputedRef } from 'vue';
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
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
    readonly move: (stride: number, auto?: boolean) => void;
    readonly pick: (step: number) => void;
    readonly place: ComputedRef<Place>;
    readonly run: ComputedRef<number>;
    readonly seek: (step: number) => void;
    readonly toggle: () => void;
}

export function use_walk(): Walk {
    const motion = usePreferredReducedMotion();
    const calm = computed(() => motion.value === 'reduce');
    const state = shallowRef(start_walk(find_place(location.hash.slice(1)), calm.value));
    const now = computed<WalkState>(() => ({ ...state.value, calm: calm.value }));

    function become(next: WalkState): void {
        assert(next.place.step >= 0, 'the steps are counted from zero');

        const { page } = state.value.place;
        state.value = next;

        if (next.place.page !== page) location.hash = at(PAGES, next.place.page).id;
    }

    function end(): void {
        become(end_step(now.value));
    }

    function hold(grabbed: boolean): void {
        assert(typeof grabbed === 'boolean', 'the timeline is held or it is not');

        become({ ...now.value, grabbed });
    }

    function move(stride: number, auto = state.value.auto): void {
        assert(Math.abs(stride) === 1, 'a move is one step forward or back');
        assert(typeof auto === 'boolean', 'the next step follows by itself or not');

        become(move_step(now.value, stride, auto));
    }

    function pick(step: number): void {
        assert(step >= 0, 'the steps are counted from zero');

        become(pick_step(now.value, step));
    }

    function seek(step: number): void {
        assert(step >= 0, 'the steps are counted from zero');

        become(seek_step(now.value, step));
    }

    function toggle(): void {
        become(toggle_play(now.value));
    }

    useEventListener('hashchange', () => {
        const wanted = find_place(location.hash.slice(1));

        if (wanted.page !== state.value.place.page) become(visit_place(now.value, wanted, true));
    });

    return {
        auto: computed(() => state.value.auto),
        end,
        frozen: computed(() => state.value.grabbed || state.value.mode === 'paused'),
        hold,
        mode: computed(() => state.value.mode),
        move,
        pick,
        place: computed(() => state.value.place),
        run: computed(() => state.value.run),
        seek,
        toggle,
    };
}
