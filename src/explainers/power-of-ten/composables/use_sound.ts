import { computed, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useDocumentVisibility, useEventListener, useStorage } from '@vueuse/core';
import { Speaker } from '@/explainers/sound/speaker';
import { find_chord, find_tune } from '@/explainers/sound/tuning';
import { assert } from '@/utils/assert';
import { PAGES, type Page } from '../content';
import type { Heard } from '@/explainers/engine/stage';
import type { Place } from '../place';

const STORAGE_KEY = 'power-of-ten-sound';

export interface Sound {
    readonly audible: ComputedRef<boolean>;
    readonly hear: (heard: Heard) => void;
    readonly toggle_sound: () => void;
}

export interface SoundOptions {
    readonly button: Readonly<Ref<{ readonly $el: HTMLElement } | null>>;
    readonly frozen: Readonly<Ref<boolean>>;
    readonly page: Readonly<Ref<Page>>;
    readonly place: Readonly<Ref<Place>>;
    readonly waiting: Readonly<Ref<boolean>>;
}

function is_mute_key(event: KeyboardEvent): boolean {
    assert(event instanceof KeyboardEvent, 'only a key can be pressed');

    if (event.key.toLowerCase() !== 'm') return false;

    return ![event.altKey, event.ctrlKey, event.metaKey, event.repeat].includes(true);
}

function is_pressable(target: EventTarget | null): boolean {
    assert(target !== undefined, 'a click lands somewhere');

    return target instanceof Element ? target.closest('a, button') !== null : false;
}

export function use_sound({ button, frozen, page, place, waiting }: SoundOptions): Sound {
    assert(button.value === null, 'the sound is set up before the page is');
    assert(typeof frozen.value === 'boolean', 'the picture stands still or it moves');
    assert(page.value.steps.length > place.value.step, 'the page has fewer steps');
    assert(typeof waiting.value === 'boolean', 'the picture is loading or it is here');

    const wanted = useStorage(STORAGE_KEY, true);
    const speaker = new Speaker(wanted.value);
    const started = ref(false);
    const visibility = useDocumentVisibility();
    const audible = computed(() => wanted.value && started.value);

    const music = computed(() => ({
        chord: find_chord(place.value.step, page.value.steps.length),
        tune: find_tune(place.value.page, PAGES.length),
    }));

    function hear(heard: Heard): void {
        assert(heard.pace > 0, 'time never stops');

        speaker.hear(heard);
    }

    function is_on_button(target: EventTarget | null): boolean {
        assert(target !== undefined, 'something is pressed somewhere');

        const on_button = target instanceof Node ? button.value?.$el.contains(target) : false;

        return on_button ?? false;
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

    useEventListener('click', ({ target }: MouseEvent) => {
        if (is_pressable(target)) speaker.tap();
    });

    useEventListener('keydown', (event: KeyboardEvent) => {
        if (is_mute_key(event)) toggle_sound();
    });

    useEventListener(['keyup', 'pointerup'], ({ target }: Event) => {
        if (!is_on_button(target)) start();
    });

    watch(frozen, (is_frozen) => speaker.freeze(is_frozen), { immediate: true });
    watch(music, (next) => speaker.turn(next), { immediate: true });
    watch(visibility, (seen) => speaker.hide(seen === 'hidden'), { immediate: true });
    watch(waiting, (is_waiting) => speaker.hush(is_waiting), { immediate: true });
    watch(wanted, (is_wanted) => speaker.want(is_wanted));
    onUnmounted(() => speaker.dispose());

    return { audible, hear, toggle_sound };
}
