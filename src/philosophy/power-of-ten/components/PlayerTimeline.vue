<template>
    <div
        ref="track"
        class="timeline"
        :class="{ held }"
        :style="{ '--steps': steps.length }"
        @lostpointercapture="release"
        @pointerdown="grab"
        @pointermove="drag"
    >
        <ol ref="list" :style="{ gridTemplateColumns: columns }">
            <li
                v-for="({ from, length, name }, index) in parts"
                :key="name"
                :style="{ '--from': from, '--length': length }"
            >
                <button
                    type="button"
                    :aria-current="index === step ? 'step' : 'false'"
                    :aria-describedby="`sentence-${index}`"
                    @click="pick($event, index)"
                >
                    <span class="label">{{ name }}</span>
                </button>
            </li>
        </ol>

        <span class="rail" aria-hidden="true">
            <span class="slide">
                <span class="ball" :style="{ '--step': step }" />
            </span>
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { assert } from '@/assert';
import { is_handheld } from '@/philosophy/engine/renderer';
import { at } from '@/philosophy/engine/vector';
import { find_parts, find_played, find_spot, round_played, type Span } from '../timeline';
import type { PageStep } from '../content';

const props = defineProps<{
    seconds: readonly number[];
    step: number;
    steps: readonly PageStep[];
}>();

const emit = defineEmits<{
    grab: [];
    pick: [step: number];
    release: [];
    seek: [step: number, share: number];
}>();

const handheld = is_handheld();
const list = useTemplateRef<HTMLOListElement>('list');
const track = useTemplateRef<HTMLDivElement>('track');
const held = ref(false);
let played = -1;
let spans: readonly Span[] = [];

const columns = computed(() => {
    return props.seconds.map((length) => `minmax(0, ${length}fr)`).join(' ');
});

const parts = computed(() => find_parts(props.seconds).map((part, index) => {
    return { ...part, name: at(props.steps, index).name };
}));

function drag(event: PointerEvent): void {
    assert(Number.isFinite(event.clientX), 'the pointer is somewhere');

    if (!held.value) return;

    const { share, step } = find_spot(spans, event.clientX);
    emit('seek', step, share);
    show(step, share);
}

function find_current(): HTMLButtonElement | null {
    return list.value?.querySelector<HTMLButtonElement>('[aria-current="step"]') ?? null;
}

function grab(event: PointerEvent): void {
    assert(event.pointerId !== undefined, 'a pointer has a number');

    if (event.button !== 0) return;

    spans = Array.from(list.value?.children ?? [], (part) => part.getBoundingClientRect());
    held.value = true;
    track.value?.setPointerCapture(event.pointerId);
    emit('grab');
    drag(event);
}

function pick(event: MouseEvent, step: number): void {
    assert(event.detail >= 0, 'the presses are counted from zero');
    assert(step >= 0, 'the steps are counted from zero');

    if (event.detail === 0) emit('pick', step);
}

function release(): void {
    held.value = false;
    emit('release');
}

function set_played(share: number): void {
    assert(share >= 0, 'a step can not be played less than not at all');

    show(props.step, share);
}

function show(step: number, share: number): void {
    assert(step >= 0, 'the steps are counted from zero');
    assert(share >= 0, 'a step can not be played less than not at all');

    const next = round_played(find_played(parts.value, { share, step }), handheld);

    if (next === played) return;

    played = next;
    track.value?.style.setProperty('--played', String(next));
}

watch(() => props.step, async (step) => {
    const focused = list.value?.contains(document.activeElement) ?? false;

    if (!held.value) show(step, 0);

    await nextTick();

    if (focused) find_current()?.focus();
});

defineExpose({ set_played });
</script>

<style scoped>
.timeline {
    --ball: 0.3125rem;
    --gap: 0.375rem;
    --played: 0;
    --slab: 1px;
    position: relative;
    height: 2.75rem;
    cursor: pointer;
    touch-action: none;
    transition: color 0.3s ease-out;
}

ol {
    display: grid;
    column-gap: var(--gap);
}

button {
    position: relative;
    display: block;
    width: 100%;
    height: 2.75rem;
}

button::before,
button::after {
    content: '';
    position: absolute;
    top: calc(50% - var(--slab) / 2);
    right: 0;
    left: 0;
    height: var(--slab);
    background: currentColor;
}

button::before {
    opacity: 0.4;
}

button::after {
    transform: scaleX(clamp(0, (var(--played) - var(--from)) / var(--length), 1));
    transform-origin: left;
}

.label {
    position: absolute;
    bottom: calc(50% + var(--name));
    left: 0;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s var(--steps-short, ease-out);
}

li:last-child .label {
    right: 0;
    left: auto;
}

button:focus-visible .label,
.held [aria-current='step'] .label {
    opacity: 1;
}

.rail {
    position: absolute;
    inset: 0 -0.5rem;
    overflow: hidden;
    pointer-events: none;
}

.slide {
    position: absolute;
    top: 0;
    right: calc(0.5rem + (var(--steps) - 1) * var(--gap));
    bottom: 0;
    left: 0.5rem;
    transform: translateX(calc(var(--played) * 100%));
}

.ball {
    position: absolute;
    top: calc(50% - var(--ball) / 2);
    left: calc(var(--ball) / -2);
    width: var(--ball);
    height: var(--ball);
    border-radius: 50%;
    background: color-mix(in srgb, var(--paper) 58%, var(--ink));
    translate: calc(var(--step) * var(--gap));
    transition: background-color 0.3s ease-out, scale 0.3s ease-out, translate 0.3s linear;
}

.held {
    color: var(--quiet);
}

.held .ball {
    background: var(--paper);
    scale: 2.2;
}

@media (any-hover: hover) {
    .timeline:not(.held) button:hover .label {
        opacity: 1;
    }

    .timeline:hover .ball {
        background: var(--paper);
        scale: 2.2;
    }
}

@media (prefers-contrast: more) {
    .ball {
        background: var(--paper);
    }
}

@media (prefers-reduced-motion: reduce) {
    .ball,
    .label,
    .timeline {
        transition: none;
    }
}
</style>
