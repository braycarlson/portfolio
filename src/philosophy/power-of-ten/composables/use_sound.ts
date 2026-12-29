import { computed, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useDocumentVisibility, useEventListener } from '@vueuse/core';
import { assert } from '@/assert';
import { use_sound_choice } from '@/philosophy/composables/use_sound_choice';
import { Speaker } from '@/philosophy/sound/speaker';
import { find_chord, find_tune } from '@/philosophy/sound/tuning';
import { is_sound_switch } from '@/philosophy/sound_switch';
import { PAGES, type Page } from '../content';
import type { Heard } from '@/philosophy/engine/stage';
import type { Place } from '../place';

export interface Sound {
    readonly audible: ComputedRef<boolean>;
    readonly hear: (heard: Heard) => void;
    readonly toggle_sound: () => void;
}

export interface SoundOptions {
    readonly frozen: Readonly<Ref<boolean>>;
    readonly page: Readonly<Ref<Page>>;
    readonly place: Readonly<Ref<Place>>;
    readonly waiting: Readonly<Ref<boolean>>;
}

function is_pressable(target: EventTarget | null): boolean {
    assert(target !== undefined, 'the event target is undefined');

    return target instanceof Element ? target.closest('a, button') !== null : false;
}

export function use_sound({ frozen, page, place, waiting }: SoundOptions): Sound {
    assert(typeof frozen.value === 'boolean', 'the frozen flag is not a boolean');
    assert(page.value.steps.length > place.value.step, 'the step index is out of range');
    assert(typeof waiting.value === 'boolean', 'the waiting flag is not a boolean');

    const wanted = use_sound_choice();
    const speaker = new Speaker(wanted.value);
    const started = ref(false);
    const visibility = useDocumentVisibility();
    const audible = computed(() => wanted.value && started.value);

    const music = computed(() => ({
        chord: find_chord(place.value.step, page.value.steps.length),
        tune: find_tune(place.value.page, PAGES.length),
    }));

    function hear(heard: Heard): void {
        assert(heard.pace > 0, 'the pace is not positive');

        speaker.hear(heard);
    }

    function start(): void {
        started.value = true;
        speaker.start();
    }

    function toggle_sound(): void {
        wanted.value = !audible.value;
        speaker.want(wanted.value);
        start();
    }

    useEventListener(window, 'click', ({ target }: MouseEvent) => {
        if (is_pressable(target)) speaker.tap();
    });

    useEventListener(window, ['keyup', 'pointerup'], (event: Event) => {
        if (!is_sound_switch(event)) start();
    });

    watch(frozen, (is_frozen) => speaker.freeze(is_frozen), { immediate: true });
    watch(music, (next) => speaker.turn(next), { immediate: true });
    watch(visibility, (seen) => speaker.hide(seen === 'hidden'), { immediate: true });
    watch(waiting, (is_waiting) => speaker.hush(is_waiting), { immediate: true });
    watch(wanted, (is_wanted) => speaker.want(is_wanted));
    onUnmounted(() => speaker.dispose());

    return { audible, hear, toggle_sound };
}
