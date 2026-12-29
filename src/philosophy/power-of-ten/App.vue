<template>
    <PlainPage v-if="failed" />

    <template v-else>
        <canvas
            ref="canvas"
            class="stage"
            role="img"
            :aria-label="step_now.picture"
        />

        <p v-if="waiting" class="loading">The animation is loading.</p>

        <main :class="page.kind">
            <a
                v-if="page.kind !== 'opening'"
                ref="name"
                class="name"
                href="#"
            >The Power of Ten</a>

            <SoundButton
                ref="button"
                class="sound"
                :audible="audible"
                @toggle="toggle_sound"
            />

            <PageHeader ref="header" :key="page.id" :page="page" />

            <section
                ref="script"
                class="script"
                :aria-label="page.name"
                :aria-live="speaks ? 'polite' : 'off'"
            >
                <SentenceBlock
                    v-if="page.kind === 'rule'"
                    :key="page.id"
                    :step="place.step"
                    :steps="page.steps"
                />

                <RuleList
                    v-else
                    ref="list"
                    class="list"
                    @point="stage?.point($event)"
                />
            </section>

            <PlayerControls
                v-if="page.kind === 'rule'"
                ref="controls"
                class="controls"
                :after="name_after"
                :before="name_before"
                :mode="mode"
                :seconds="source.scene.seconds"
                :step="place.step"
                :steps="page.steps"
                @grab="hold(true)"
                @pick="pick"
                @release="hold(false)"
                @seek="jump"
                @skip="move($event)"
                @toggle="toggle"
            />

            <OnwardLink
                v-if="onward"
                class="onward"
                :href="onward.href"
                :label="onward.label"
                :lit="ended"
                :named="page.kind === 'opening'"
            />
        </main>
    </template>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { assert } from '@/assert';
import { Stage } from '@/philosophy/engine/stage';
import OnwardLink from './components/OnwardLink.vue';
import PageHeader from './components/PageHeader.vue';
import PlainPage from './components/PlainPage.vue';
import PlayerControls from './components/PlayerControls.vue';
import RuleList from './components/RuleList.vue';
import SentenceBlock from './components/SentenceBlock.vue';
import SoundButton from './components/SoundButton.vue';
import { use_layout } from './composables/use_layout';
import { use_philosophy } from './composables/use_philosophy';
import { use_sound } from './composables/use_sound';
import { PAGES } from './content';
import { find_source } from './scenes';
import type { Pair } from '@/philosophy/engine/vector';

const failed = ref(false);

const {
    auto,
    end,
    frozen,
    hold,
    mode,
    move,
    name_after,
    name_before,
    page,
    page_after,
    pick,
    place,
    run,
    seek,
    step_now,
    toggle,
} = use_philosophy(failed);

const button = useTemplateRef<InstanceType<typeof SoundButton>>('button');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const controls = useTemplateRef<InstanceType<typeof PlayerControls>>('controls');
const header = useTemplateRef<InstanceType<typeof PageHeader>>('header');
const list = useTemplateRef<InstanceType<typeof RuleList>>('list');
const name = useTemplateRef<HTMLAnchorElement>('name');
const script = useTemplateRef<HTMLElement>('script');
const measure = use_layout({ controls, header, name, script });

const onward = computed(() => {
    const { value: after } = page_after;
    const start = page.value.kind === 'opening';

    if (!after) return null;

    return { href: `#${after.id}`, label: start ? 'Start with the first rule' : after.name };
});

const ended = computed(() => {
    if (page.value.kind === 'opening') return true;

    return mode.value === 'ended' && place.value.step === page.value.steps.length - 1;
});

const source = computed(() => find_source(place.value.page));

const speaks = computed(() => {
    const plays = mode.value === 'playing' && auto.value;

    return page.value.kind === 'rule' && !plays;
});

const stage = shallowRef<Stage | null>(null);
const waiting = ref(true);
const { audible, hear, toggle_sound } = use_sound({ button, frozen, page, place, waiting });

function fail(error: unknown): void {
    assert(error !== undefined, 'something went wrong without a reason');

    failed.value = true;

    throw error;
}

function freeze(): void {
    if (frozen.value) {
        stage.value?.pause();
    } else {
        stage.value?.resume();
    }
}

function jump(step: number, share: number): void {
    assert(step >= 0, 'the steps are counted from zero');
    assert(share >= 0, 'a moment comes after the start of its step');

    seek(step);
    stage.value?.seek(source.value, step, share);
}

function open(): void {
    if (!canvas.value) return;

    try {
        stage.value = Stage.open({
            canvas: canvas.value,
            measure,
            on_anchors: set_anchors,
            on_end: end,
            on_fail: fail,
            on_heard: hear,
            on_played: set_played,
            on_wait: set_waiting,
            sources: PAGES.map((_, index) => find_source(index)),
        });
    } catch (error) {
        fail(error);
    }

    failed.value = stage.value === null;
    freeze();
    show();
}

function set_anchors(spots: readonly Pair[], active: number | null): void {
    assert(Array.isArray(spots), 'the rules have no spots');
    assert(active === null || active >= 0, 'the rules are counted from zero');

    list.value?.place(spots, active);
}

function set_played(share: number): void {
    assert(share >= 0, 'a step can not be played less than not at all');

    controls.value?.set_played(share);
}

function set_waiting(is_waiting: boolean): void {
    assert(typeof is_waiting === 'boolean', 'the picture is loading or it is here');

    waiting.value = is_waiting;
}

function show(): void {
    stage.value?.show(source.value, place.value.step);
}

watch(frozen, freeze);
watch(run, show, { flush: 'post' });

onMounted(() => {
    assert(canvas.value !== null, 'the page has no canvas');

    requestAnimationFrame(() => requestAnimationFrame(open));
});

onUnmounted(() => stage.value?.dispose());
</script>

<style scoped>
.stage {
    position: fixed;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
}

main {
    --rise: clamp(0.5rem, 1.4vh, 1rem);
    --row: 2.75rem;
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: var(--head) var(--side) var(--foot);
}

.rule::after {
    content: '';
    position: absolute;
    z-index: -1;
    right: 0;
    bottom: 0;
    left: 0;
    height: calc(var(--foot) + var(--row) + clamp(8.5rem, 24vh, 10rem));
    background: linear-gradient(
        to top,
        rgba(5, 8, 12, 0.64),
        rgba(5, 8, 12, 0.55) 30%,
        rgba(5, 8, 12, 0.33) 62%,
        rgba(5, 8, 12, 0.11) 86%,
        rgba(5, 8, 12, 0)
    );
}

.sound {
    position: absolute;
    z-index: 1;
    top: calc(var(--head) - 0.75rem);
    right: calc(var(--side) - 0.75rem);
}

.name {
    position: absolute;
    top: calc(var(--head) - 0.625rem);
    right: calc(var(--side) + 2.75rem);
    color: var(--quiet);
    font-size: 1.0625rem;
    line-height: 2.75rem;
    text-decoration: none;
    transition: color 0.3s ease-out;
}

.name:hover {
    color: var(--paper);
}

.script {
    margin: auto 0 calc(var(--row) + var(--rise));
}

.rule .script {
    align-self: flex-end;
    width: var(--column);
}

.controls {
    position: absolute;
    bottom: var(--foot);
    left: var(--side);
    width: clamp(20rem, 30vw, 34rem);
}

.onward {
    position: absolute;
    right: var(--side);
    bottom: var(--foot);
}

.loading {
    position: fixed;
    top: 50%;
    left: var(--side);
    color: var(--quiet);
    animation: arrive 0.4s var(--steps-short, ease) 1.5s backwards;
}

@media (prefers-reduced-motion: reduce) {
    .name {
        transition: none;
    }
}

@media (max-aspect-ratio: 1/1) {
    .rule {
        --row: 5.5rem;
    }

    .sound {
        top: calc(var(--head) - 1rem);
    }

    .controls {
        right: var(--side);
        width: auto;
    }

    .name {
        position: static;
        align-self: flex-start;
        margin: -0.875rem 0 -0.125rem;
        font-size: 1rem;
    }

    .closing .list {
        display: none;
    }
}

@media (max-height: 30rem) {
    .name {
        font-size: 0.9375rem;
    }

    .closing .list {
        display: none;
    }
}

@media (min-width: 62rem) and (min-aspect-ratio: 5/4) {
    .list {
        min-height: 4.5rem;
    }
}
</style>
