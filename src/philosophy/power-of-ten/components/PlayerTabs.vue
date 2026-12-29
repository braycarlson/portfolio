<template>
    <StepTabs
        ref="tabs"
        class="player"
        :class="{ held }"
        :ended="mode === 'ended' && step === steps.length - 1"
        :next="next"
        :step="step"
        :steps="steps"
        @click.capture="settle"
        @lostpointercapture.self="release"
        @next="emit('next')"
        @pick="emit('pick', $event)"
        @pointerdown="press"
        @pointermove="drag"
        @touchend.passive.stop
        @touchstart.passive.stop
    >
        <IconButton
            class="play"
            :icon="action.icon"
            :label="action.label"
            @click="emit('toggle')"
        />
    </StepTabs>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { assert } from '@/assert';
import IconButton from '@/philosophy/components/IconButton.vue';
import StepTabs from '@/philosophy/components/StepTabs.vue';
import { is_handheld } from '@/philosophy/engine/renderer';
import { find_spot, round_played, type Span } from '../timeline';
import type { PageStep } from '../content';
import type { Mode } from '../walk';
import type { Next } from '@/philosophy/outline';

const { mode, step, steps } = defineProps<{
    mode: Mode;
    next: Next;
    step: number;
    steps: readonly PageStep[];
}>();

const emit = defineEmits<{
    grab: [];
    next: [];
    pick: [step: number];
    release: [];
    seek: [step: number, share: number];
    toggle: [];
}>();

const DRAG_MIN = 5;
const PAUSE = Object.freeze({ icon: 'pause', label: 'Pause' } as const);
const PLAY = Object.freeze({ icon: 'play', label: 'Play' } as const);
const REPLAY = Object.freeze({ icon: 'replay', label: 'Play again' } as const);

const handheld = is_handheld();
const held = ref(false);
const tabs = useTemplateRef<InstanceType<typeof StepTabs>>('tabs');
let dragged = false;
let played = -1;
let pressed: number | null = null;
let spans: readonly Span[] = [];

const action = computed(() => {
    if (mode === 'playing') return PAUSE;
    if (mode === 'paused') return PLAY;

    return step === steps.length - 1 ? REPLAY : PLAY;
});

function drag({ buttons, 'clientX': x, 'pointerId': pointer }: PointerEvent): void {
    assert(Number.isFinite(x), 'the pointer position is not finite');

    if (buttons === 0) pressed = null;
    if (pressed === null) return;

    if (!held.value) {
        if (Math.abs(x - pressed) < DRAG_MIN) return;

        dragged = true;
        held.value = true;
        find_root().setPointerCapture(pointer);
        emit('grab');
    }

    const { share, step: wanted } = find_spot(spans, x);
    emit('seek', wanted, share);
    show(share);
}

function find_root(): HTMLElement {
    assert(tabs.value !== null, 'the tabs are not in the document');

    return tabs.value.$el as HTMLElement;
}

function press({ button, 'clientX': x, target }: PointerEvent): void {
    assert(Number.isFinite(x), 'the pointer position is not finite');

    dragged = false;

    if (button !== 0) return;
    if (!(target instanceof Element)) return;
    if (!target.closest('.step')) return;

    const names = find_root().querySelectorAll('.step');
    pressed = x;
    spans = Array.from(names, (name) => name.getBoundingClientRect());
}

function release(): void {
    pressed = null;

    if (!held.value) return;

    held.value = false;
    emit('release');
}

function set_played(share: number): void {
    assert(share >= 0, 'the share is negative');

    show(share);
}

function settle(event: MouseEvent): void {
    assert(event.detail >= 0, 'the click count is negative');

    pressed = null;

    if (dragged) event.stopPropagation();

    dragged = false;
}

function show(share: number): void {
    assert(share >= 0, 'the share is negative');

    const next_played = round_played(share, handheld);

    if (next_played === played) return;

    played = next_played;
    find_root().style.setProperty('--played', String(played));
}

watch(() => step, () => { if (!held.value) show(0); });

defineExpose({ set_played });
</script>

<style scoped>
.player {
    --played: 0;
    --track: color-mix(in srgb, var(--accent) 32%, transparent);
    touch-action: none;
}

.play {
    margin-left: calc(-0.25 * var(--cell));
    pointer-events: auto;
    translate: 0 calc(-1 * var(--drop));
}

.player :deep(.step) {
    line-height: 2.75rem;
    padding: 0;
}

.player :deep(.step)::after {
    bottom: 0.5rem;
}

.player :deep(.step[aria-current='step']) {
    background-image: linear-gradient(var(--track), var(--track));
    background-position: 0 calc(100% - 0.5rem);
    background-repeat: no-repeat;
    background-size: 100% var(--line);
}

.player :deep(.step[aria-current='step'])::before {
    --ball: 5px;
    content: '';
    position: absolute;
    right: var(--ball);
    bottom: calc(0.5rem + var(--line) / 2 - var(--ball));
    left: calc(-1 * var(--ball));
    height: calc(2 * var(--ball));
    background: radial-gradient(
        circle at var(--ball) 50%,
        var(--accent) calc(var(--ball) - 0.5px),
        transparent var(--ball)
    );
    opacity: 0;
    transform: translateX(calc(var(--played) * 100%));
    transition: opacity 0.2s var(--steps-short, ease);
}

.held {
    cursor: grabbing;
}

.held :deep(.step) {
    cursor: grabbing;
}

.held :deep(.step[aria-current='step'])::before {
    opacity: 1;
}

@media (any-hover: hover) {
    .player :deep(.step[aria-current='step']:hover)::before {
        opacity: 1;
    }
}

@media (forced-colors: active) {
    .player {
        --track: GrayText;
    }
}

@media (max-aspect-ratio: 1/1) {
    .player {
        flex-wrap: wrap;
    }

    .player :deep(.next) {
        line-height: 2.75rem;
        padding: 0;
    }

    .player :deep(.steps) {
        order: -1;
        flex-basis: 100%;
        gap: 0 clamp(9px, 5vw - 7px, 28px);
    }
}

@media (prefers-reduced-motion: reduce) {
    .play {
        display: none;
    }
}
</style>
