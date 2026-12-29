<template>
    <PlainPage v-if="plain" />

    <template v-else>
        <canvas
            :key="tries"
            ref="canvas"
            class="stage"
            role="img"
            :aria-label="step_now.picture"
            :data-busy="busy"
            @click="move(1)"
            @webglcontextlost="restart"
        />

        <main :key="plays" class="words" :data-late="page.part === null">
            <div ref="container" class="container">
                <StepNotes :key="page.id" :page="page" :step="place.step" />

                <p v-if="missing === page.id" class="missing" role="alert">
                    The picture didn’t load.
                    <button type="button" @click="reload">Reload the page</button>
                </p>

                <StepTabs
                    :after="page_after"
                    :step="place.step"
                    :steps="page.steps"
                    @next="go(place.page + 1, 0)"
                    @pick="go(place.page, $event)"
                />
            </div>
        </main>

        <header class="bar">
            <SetList :page="place.page" @pick="go($event, 0)" />

            <SoundSwitch
                :failure="failure"
                :invites="invites"
                :on="on"
                :read_glow="() => speaker.read_glow()"
                @start="speaker.start(true)"
                @stop="speaker.stop()"
            />
        </header>

        <p class="spoken" aria-live="polite">{{ spoken }}</p>
    </template>
</template>

<script setup lang="ts">
import {
    computed,
    nextTick,
    onMounted,
    onUnmounted,
    ref,
    useTemplateRef,
    watch,
} from 'vue';
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core';
import { assert } from '@/assert';
import { use_scroll_container } from '@/philosophy/composables/use_scroll_container';
import { at } from '@/philosophy/engine/vector';
import PlainPage from './components/PlainPage.vue';
import SetList from './components/SetList.vue';
import SoundSwitch from './components/SoundSwitch.vue';
import StepNotes from './components/StepNotes.vue';
import StepTabs from './components/StepTabs.vue';
import { use_sound } from './composables/use_sound';
import { use_walk } from './composables/use_walk';
import { PAGES } from './content';
import { Night } from './engine/night';
import type { Place } from './place';

const TRIES_MAX = 4;

const plain = ref(false);
const { go, move, page, page_after, place } = use_walk(plain);
const busy = ref(false);
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const container = useTemplateRef<HTMLElement>('container');
const missing = ref('');
const motion = usePreferredReducedMotion();
const plays = ref(0);
const spoken = ref('');
const step_now = computed(() => at(page.value.steps, place.value.step));
const tries = ref(1);
let night: Night | null = null;

const speaker = use_sound({
    has_picture,
    is_still,
    page,
    page_after,
    place,
    replay,
});

const { failure, on } = speaker;
const invites = computed(() => page.value.part === null && !on.value);

async function begin(): Promise<void> {
    assert(canvas.value !== null, 'the canvas is missing');

    const tried = tries.value;
    const still = motion.value === 'reduce';
    const opened = await Night.open(canvas.value, still, page.value.id).catch(warn);

    if (tries.value !== tried) return;

    night = opened;
    plain.value = opened === null;

    if (!opened) return;

    opened.listen((moment) => { speaker.follow(moment); });
    await show();

    if (night === opened) await opened.play();
}

function has_picture(): boolean {
    return night !== null;
}

function is_still(): boolean {
    return night?.still === true;
}

function reload(): void {
    location.reload();
}

function replay(): void {
    if (page.value.part !== null) return;
    if (night === null) return;
    if (night.still) return;

    plays.value += 1;
    void night.replay();
}

async function restart(): Promise<void> {
    night?.dispose();
    night = null;
    tries.value += 1;
    plain.value = tries.value > TRIES_MAX;

    if (plain.value) return;

    await nextTick();
    await begin();
}

async function show(): Promise<void> {
    if (!night) return;

    const { id } = page.value;
    const asked = place.value;
    busy.value = night.still;

    try {
        await night.show({ id, step: asked.step });
    } catch {
        missing.value = id;

        return;
    } finally {
        if (place.value === asked) busy.value = false;
    }

    if (missing.value === id) missing.value = '';
    if (page_after.value) night?.prepare(page_after.value.id).catch(warn);
}

function speak(now: Place, before: Place): void {
    assert(now !== before, 'nothing is new');
    assert(now.page < PAGES.length, 'there is no such page');

    const { heading, text } = step_now.value;
    const words = [heading, text];
    spoken.value = (now.page === before.page ? words : [`${page.value.name}:`, ...words]).join(' ');
    container.value?.scrollTo(0, 0);
}

function warn(error: unknown): null {
    assert(error !== undefined, 'something went wrong without a reason');
    console.warn('The picture is unavailable:', error);

    return null;
}

onMounted(begin);
onUnmounted(() => { night?.dispose(); });
use_scroll_container(container);
useEventListener('resize', () => { night?.fit(); });

useEventListener('pointermove', (event: PointerEvent) => {
    night?.point([event.clientX / innerWidth - 0.5, 0.5 - event.clientY / innerHeight]);
});

watch(place, speak);
watch(place, () => { void show(); });
watch(motion, () => { void restart(); });
watch(plain, (now) => { if (now) speaker.close(); });
</script>

<style scoped>
.stage {
    cursor: pointer;
    display: block;
    height: 100%;
    inset: 0;
    position: fixed;
    transition: opacity 0.3s var(--steps-short, ease);
    width: 100%;
}

.stage[data-busy='true'] {
    opacity: 0;
    transition: opacity 0.2s var(--steps-short, ease) 0.1s;
}

.bar {
    align-items: baseline;
    display: flex;
    gap: 0 clamp(1.4rem, 2vw, 2.1rem);
    left: clamp(1.5rem, 4.6vw, 6rem);
    position: fixed;
    top: clamp(1.25rem, 4vh, 2.75rem);
}

.missing {
    font-size: clamp(1rem, 1.32vw, 1.5rem);
    line-height: 1.46;
    margin-top: 0.85em;
}

.missing button {
    border-bottom: 2px solid var(--brass);
    padding: 0;
    pointer-events: auto;
}

.words {
    bottom: clamp(1.75rem, 6.2vh, 4.5rem);
    left: clamp(1.5rem, 4.6vw, 6rem);
    max-width: min(30vw, 31rem);
    pointer-events: none;
    position: fixed;
}

@keyframes arrive {
    from {
        opacity: 0;
        visibility: hidden;
    }
}

@media (min-aspect-ratio: 12/5) {
    .stage {
        left: calc(50vw - 120vh);
        mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
        width: 240vh;
    }
}

.words[data-late='true'] {
    animation: arrive 1.4s var(--steps-long, ease) 5.4s backwards;
}

.words:has(~ .bar dialog[open]) {
    opacity: 0;
}

.words::before {
    background: radial-gradient(closest-side, rgb(4 5 11 / 80%) 24%, transparent);
    content: '';
    inset: -7rem -9rem -8rem -10rem;
    position: absolute;
    z-index: -1;
}

@media (max-aspect-ratio: 1/1) {
    .words {
        max-width: none;
        right: clamp(1.5rem, 4.6vw, 6rem);
    }

    .words::before {
        background: linear-gradient(to top, rgb(4 5 11 / 90%) 58%, transparent);
        inset: -6rem -6rem -8rem;
    }
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .bar {
        top: 0.35rem;
    }

    .words {
        bottom: 1.1rem;
        max-width: 38vw;
    }
}

@media (max-height: 19rem), (max-height: 27rem) and (max-aspect-ratio: 1/1) {
    .bar {
        top: 0.35rem;
    }

    .bar :deep(.opener)::before {
        content: none;
    }

    .container {
        margin-left: -0.5rem;
        max-height: calc(100vh - 3.5rem);
        overflow-y: auto;
        padding: 0 0.5rem 0.4rem;
        pointer-events: auto;
    }

    .words {
        bottom: 0.6rem;
    }

    .words::after {
        background: linear-gradient(to bottom, rgb(4 5 11 / 80%) 50%, transparent);
        content: '';
        inset: 0 0 auto;
        height: 6rem;
        position: fixed;
        z-index: -1;
    }
}

@media (prefers-reduced-motion: reduce) {
    .words[data-late='true'] {
        animation: none;
    }
}
</style>
