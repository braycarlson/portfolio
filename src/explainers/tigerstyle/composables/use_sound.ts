import { onUnmounted, watch, type ComputedRef, type Ref } from 'vue';
import {
    useDocumentVisibility,
    useEventListener,
    useLocalStorage,
    useRafFn,
} from '@vueuse/core';
import { assert } from '@/utils/assert';
import { Speaker } from '../sound/speaker';
import { StillClock } from '../sound/still';
import type { Page } from '../content';
import type { Place } from '../place';

const GESTURES = Object.freeze(['click', 'keydown', 'pointerup', 'touchend'] as const);
const WANTED = 'tigerstyle-sound';

export interface Club {
    readonly has_picture: () => boolean;
    readonly is_still: () => boolean;
    readonly page: ComputedRef<Page>;
    readonly page_after: ComputedRef<Page | null>;
    readonly place: Readonly<Ref<Place>>;
    readonly replay: () => void;
}

export function use_sound(club: Club): Speaker {
    assert(typeof club.has_picture === 'function', 'the page has a picture or it is plain');
    assert(typeof club.is_still === 'function', 'the page is still or it moves');
    assert(club.page.value.steps.length > 0, 'a page has at least one step');

    const { has_picture, is_still, page, page_after, place, replay } = club;
    const clock = new StillClock();
    const visibility = useDocumentVisibility();
    const wanted = useLocalStorage(WANTED, false, { 'writeDefaults': false });
    const speaker = new Speaker({ create_context, read_pages, replay, wanted });

    function read_pages(): readonly string[] {
        return [page.value.id, ...(page_after.value ? [page_after.value.id] : [])];
    }

    useEventListener([...GESTURES], ({ target }: Event) => {
        if (!wanted.value) return;

        if (speaker.on.value) {
            speaker.wake();

            return;
        }

        const mine = target instanceof Element && target.closest('[data-sound]') !== null;

        if (mine) return;
        if (has_picture()) void speaker.start(false);
    });

    useRafFn(({ delta }) => {
        if (!is_still()) return;

        speaker.follow(clock.read(page.value.id, place.value.step, delta / 1000));
    });

    watch(place, (now, before) => {
        speaker.move(now.page === before.page ? 'tap' : 'sweep');
    });

    watch(visibility, (seen) => {
        if (!speaker.on.value) return;

        if (seen === 'hidden') speaker.rest();
        else speaker.wake();
    });

    onUnmounted(() => { speaker.close(); });

    return speaker;
}

function create_context(): AudioContext {
    return new AudioContext({ 'latencyHint': 'balanced' });
}
