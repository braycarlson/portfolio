<template>
    <PlainPage v-if="plain" />

    <template v-else>
        <canvas
            :key="turn"
            ref="canvas"
            class="stage"
            role="img"
            :aria-label="step_now.picture"
            :data-busy="busy"
            @click="follow_click"
            @webglcontextlost="lose"
        />

        <main class="words" :data-set="is_set" :style="{ '--ratio': ratio }">
            <Narrator :talk="talk" />

            <div ref="container" class="container" @click="follow_click">
                <p class="plate topic" aria-hidden="true">{{ page.name }}</p>

                <StepNotes
                    :goes_on="page_after !== null || place.step < page.steps.length - 1"
                    :page="page"
                    :step="place.step"
                    :talk="talk"
                    @fit="follow_fit"
                />

                <p
                    v-if="missing === page.id"
                    class="missing"
                    role="alert"
                    @click.stop
                >
                    The picture could not be loaded.
                    <button type="button" @click="reload">Reload the page</button>
                </p>

                <StepTabs
                    class="tabs"
                    :next="next"
                    :step="place.step"
                    :steps="page.steps"
                    @click.stop
                    @next="go(place.page + 1, 0)"
                    @pick="go(place.page, $event)"
                />
            </div>
        </main>

        <p class="spoken" aria-live="polite">{{ spoken }}</p>
    </template>

    <StoryBar
        class="bar"
        :failure="failure"
        :on="on"
        :outline="OUTLINE"
        :plain="plain"
        :scene="place.page"
        @pick="go($event, 0)"
        @toggle="speaker.toggle()"
    />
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
import {
    until,
    useDevicePixelRatio,
    useEventListener,
    usePreferredReducedMotion,
    useRafFn,
} from '@vueuse/core';
import { assert } from '@/assert';
import StepTabs from '@/philosophy/components/StepTabs.vue';
import StoryBar from '@/philosophy/components/StoryBar.vue';
import { use_press } from '@/philosophy/composables/use_gestures';
import { use_scroll_container } from '@/philosophy/composables/use_scroll_container';
import { use_title } from '@/philosophy/composables/use_title';
import { clamp } from '@/philosophy/engine/easing';
import { wait_for_paint } from '@/philosophy/engine/frame';
import { at } from '@/philosophy/engine/vector';
import { find_next, outline } from '@/philosophy/outline';
import { TESTING } from '@/philosophy/stories';
import Narrator from './components/Narrator.vue';
import PlainPage from './components/PlainPage.vue';
import StepNotes from './components/StepNotes.vue';
import { use_sound } from './composables/use_sound';
import { use_speech } from './composables/use_speech';
import { use_walk } from './composables/use_walk';
import { PAGES, PARTS } from './content';
import { fetch_image } from './engine/fetch';
import { Loader } from './engine/loader';
import { find_need, list_files } from './engine/strips';
import { Watch, type Cover, type Order } from './engine/watch';
import type { Place } from './place';
import { load_scene } from './scenes';
import { can_hide } from './unsaid';

const COLUMN_MOST = 0.6;
const LOSSES_MAX = 3;
const OUTLINE = outline(PAGES, PARTS, TESTING);
const WORDS_WAIT_MS = 2000;

const plain = ref(false);
const { go, move, page, page_after, place } = use_walk(plain);
const speaker = use_sound({ has_picture, page, page_after, place });
const { failure, on } = speaker;
const busy = ref(false);
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const container = useTemplateRef<HTMLElement>('container');
const missing = ref('');
const motion = usePreferredReducedMotion();
const next = computed(() => find_next(PAGES, place.value.page, TESTING));
const is_set = ref(false);
const is_still = computed(() => plain.value || motion.value === 'reduce' || !can_hide());
const { pixelRatio: ratio } = useDevicePixelRatio();
const spoken = ref('');
const step_now = computed(() => at(page.value.steps, place.value.step));
const turn = ref(1);
const words = computed(() => `${step_now.value.heading} ${step_now.value.text}`);
const talk = use_speech(words, is_still);
const loader = new Loader(fetch_image);
let losses = 0;
let player: Watch | null = null;

async function begin(): Promise<void> {
    assert(canvas.value !== null, 'the canvas element is null');

    const begun = turn.value;
    const need = find_need(page.value.id);
    const still = motion.value === 'reduce';
    plain.value = typeof WebGL2RenderingContext === 'undefined';

    if (plain.value) return;

    loader.request(list_files(need));
    void Promise.allSettled([load_scene(page.value.id)]);
    await until(is_set).toBe(true, { timeout: WORDS_WAIT_MS });
    await wait_for_paint();

    if (turn.value !== begun) return;

    const opened = await Watch.open(canvas.value, { loader, need, still }).catch(warn);

    if (turn.value !== begun) {
        opened?.dispose();

        return;
    }

    player = opened;
    plain.value = opened === null;

    if (!opened) {
        loader.clear();

        return;
    }

    await show();

    if (player === opened) await opened.play();
}

function find_cover(): Cover {
    const words = container.value?.getBoundingClientRect();

    if (!words) return { left: 0, low: 0 };

    const [wide, tall] = [Math.max(1, innerWidth), Math.max(1, innerHeight)];

    if (words.right < wide * COLUMN_MOST) return { left: clamp(words.right / wide, 0, 1), low: 0 };

    return { left: 0, low: clamp(1 - words.top / tall, 0, 1) };
}

function follow_click(): void {
    if (getSelection()?.isCollapsed ?? true) go_on();
}

function follow_fit(): void {
    is_set.value = true;
    player?.fit();
}

function go_on(): void {
    assert(!plain.value, 'the plain page without animations is shown');

    if (!talk.finish()) move(1);
}

function has_picture(): boolean {
    return player !== null;
}

async function look_ahead(shown: Watch, id: string): Promise<void> {
    assert(id.length > 0, 'the page id is empty');

    try {
        await Promise.all([load_scene(id), shown.prepare(find_need(id))]);
    } catch (error) {
        if (player === shown) warn(error);
    }
}

async function lose({ target }: Event): Promise<void> {
    if (target !== canvas.value) return;

    losses += 1;
    plain.value = losses > LOSSES_MAX;
    await restart();
}

function read_order(): Order {
    const { id } = page.value;
    const scene = load_scene(id).then((loaded) => speaker.overhear(id, loaded));

    return { cover: find_cover, need: find_need(id), scene, step: place.value.step };
}

function reload(): void {
    location.reload();
}

async function restart(): Promise<void> {
    player?.dispose();
    player = null;
    turn.value += 1;

    if (plain.value) return;

    await nextTick();
    await begin();
}

async function show(): Promise<void> {
    const shown = player;

    if (!shown) return;

    const { id } = page.value;
    const asked = place.value;
    const after = page_after.value;
    busy.value = shown.still;

    const failure = await shown.show(read_order()).then(() => null, (error: Error) => error);

    if (player !== shown) return;
    if (place.value === asked) busy.value = false;

    if (failure) {
        warn(failure);
        missing.value = id;

        return;
    }

    if (missing.value === id) missing.value = '';
    if (place.value !== asked) return;
    if (!shown.still) speaker.turn(id);
    if (after) void look_ahead(shown, after.id);
}

function speak(now: Place, before: Place): void {
    assert(now !== before, 'the new and the previous place are the same object');

    const { heading, text } = step_now.value;
    const words = [heading, text];
    spoken.value = (now.page === before.page ? words : [`${page.value.name}:`, ...words]).join(' ');
    container.value?.scrollTo(0, 0);
}

function warn(error: unknown): null {
    assert(error !== undefined, 'the error is undefined');
    console.warn('The picture is unavailable:', error);

    return null;
}

onMounted(begin);

onUnmounted(() => {
    loader.clear();
    player?.dispose();
});

use_press(() => (plain.value ? null : window), go_on);
use_scroll_container(container);
use_title(page, TESTING);
useEventListener('resize', () => { player?.fit(); });
useRafFn(({ delta }) => { if (is_set.value) talk.advance(delta / 1000); });

useEventListener('pointermove', (event: PointerEvent) => {
    const across = clamp(event.clientX / innerWidth * 2 - 1, -1, 1);
    const along = clamp(1 - event.clientY / innerHeight * 2, -1, 1);
    player?.point([across, along]);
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

.bar::before {
    border: 16px solid transparent;
    border-image: url('./frame.png') 8 fill / 16px;
    content: '';
    image-rendering: pixelated;
    inset: -2px;
    position: absolute;
    z-index: -1;
}

.tabs {
    height: round(up, 2.35rem, var(--device));
    margin-top: round(clamp(0.3rem, 1.1vh, 0.8rem), var(--device));
}

.container {
    border: calc(9 * var(--pixel)) solid transparent;
    border-image: url('./narrator/box.png') 9 fill / calc(9 * var(--pixel));
    cursor: pointer;
    padding: calc(7 * var(--pixel)) 0.7rem 0 calc(97 * var(--pixel) + 1.7rem);
    pointer-events: auto;
    position: relative;
}

.topic {
    color: var(--gold);
    left: calc(97 * var(--pixel) + 0.7rem);
    position: absolute;
    top: calc(-15 * var(--pixel));
}

.missing {
    font-size: clamp(1.1rem, 1.3vw, 1.4rem);
    line-height: 1.4;
    margin-top: 0.85em;
}

.missing button {
    border-bottom: 2px solid var(--gold);
    padding: 0;
}

.words {
    --device: calc(1px / var(--ratio));
    --pixel: calc(1px * var(--scale));
    --scale: calc(max(1, round(var(--size) * var(--ratio), 1)) / var(--ratio));
    --size: 1.9;
    --wide: min(64rem, 100vw - 2 * var(--side));

    bottom: round(var(--side), var(--device));
    image-rendering: pixelated;
    left: round((100vw - var(--wide)) / 2, var(--device));
    pointer-events: none;
    position: fixed;
    width: var(--wide);
}

.words[data-set='false'],
.words:has(~ .bar dialog[open]) {
    opacity: 0;
}

@media (max-width: 40rem) {
    .container {
        padding: round(0.9rem, var(--device)) 0.3rem 0;
    }

    .topic {
        font-size: min(1.05rem, 4.25vw);
    }

    .words {
        --size: 1.22;
    }
}

@media (max-width: 24rem) {
    .words {
        --size: 1;
    }
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .container {
        padding: round(0.95rem, var(--device)) 0.3rem 0;
    }

    .tabs {
        height: round(up, 2.1rem, var(--device));
        margin-top: round(0.3rem, var(--device));
    }

    .topic {
        font-size: 1rem;
    }

    .words {
        --size: 1;
        --wide: max(40vw, 20rem, min(21rem, 57vw));

        left: round(var(--side), var(--device));
    }
}

@media (max-height: 20rem), (max-height: 27rem) and (max-aspect-ratio: 1/1) {
    .container {
        max-height: calc(100vh - 3.9rem);
        overflow-y: auto;
        padding-top: 0;
    }

    .narrator {
        display: none;
    }

    .topic {
        border: 0;
        line-height: 1.2;
        margin-bottom: 0.35em;
        padding: 0;
        position: static;
    }
}
</style>
