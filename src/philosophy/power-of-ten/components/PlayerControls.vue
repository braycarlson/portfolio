<template>
    <div
        class="player"
        :class="{ paused: mode === 'paused' }"
        role="group"
        aria-label="Player"
        @mousedown.prevent
    >
        <button
            class="skip previous"
            type="button"
            :aria-label="`Previous step: ${before}`"
            @click="emit('skip', -1)"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 5.75v12.5M18 6 9.5 12l8.5 6" />
            </svg>

            <span class="label">{{ before }}</span>
        </button>

        <button
            class="play"
            type="button"
            :aria-label="action.label"
            @click="emit('toggle')"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path :d="action.shape" />
            </svg>
        </button>

        <button
            class="skip next"
            type="button"
            :aria-label="`Next step: ${after}`"
            @click="emit('skip', 1)"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 5.75v12.5M6 6l8.5 6L6 18" />
            </svg>

            <span class="label">{{ after }}</span>
        </button>

        <PlayerTimeline
            ref="timeline"
            class="track"
            :seconds="seconds"
            :step="step"
            :steps="steps"
            @grab="emit('grab')"
            @pick="emit('pick', $event)"
            @release="emit('release')"
            @seek="(wanted, share) => emit('seek', wanted, share)"
        />
    </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { assert } from '@/assert';
import PlayerTimeline from './PlayerTimeline.vue';
import type { PageStep } from '../content';
import type { Mode } from '../walk';

const props = defineProps<{
    after: string;
    before: string;
    mode: Mode;
    seconds: readonly number[];
    step: number;
    steps: readonly PageStep[];
}>();

const emit = defineEmits<{
    grab: [];
    pick: [step: number];
    release: [];
    seek: [step: number, share: number];
    skip: [stride: number];
    toggle: [];
}>();

const PAUSE = Object.freeze({ label: 'Pause', shape: 'M9 5.75v12.5M15 5.75v12.5' });
const PLAY = Object.freeze({ label: 'Play', shape: 'M8 5.5 18.5 12 8 18.5z' });

const REPLAY = Object.freeze({
    label: 'Play again',
    shape: 'M5 12a7 7 0 1 0 2.75-5.56L5 8.75M5 4.5v4.25h4.25',
});

const timeline = useTemplateRef<InstanceType<typeof PlayerTimeline>>('timeline');

const action = computed(() => {
    const last = props.step === props.steps.length - 1;

    if (props.mode === 'playing') return PAUSE;
    if (props.mode === 'paused') return PLAY;

    return last ? REPLAY : PLAY;
});

function set_played(share: number): void {
    assert(share >= 0, 'a step can not be played less than not at all');

    timeline.value?.set_played(share);
}

defineExpose({ set_played });
</script>

<style scoped>
.player {
    --name: 1rem;
    display: grid;
    grid-template: 'previous play next track' / auto auto auto minmax(0, 1fr);
    align-items: center;
    color: var(--mute);
    transition: color 0.3s ease-out;
}

.previous {
    grid-area: previous;
    margin-left: -0.875rem;
}

.next {
    grid-area: next;
}

.play {
    grid-area: play;
}

.track {
    grid-area: track;
    margin-left: 1rem;
}

button {
    position: relative;
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.75rem;
    transition: color 0.3s ease-out;
}

svg {
    width: 1.125rem;
    height: 1.125rem;
}

.label {
    position: absolute;
    bottom: calc(50% + var(--name));
    left: 50%;
    opacity: 0;
    pointer-events: none;
    transform: translateX(-50%);
    transition: opacity 0.3s var(--steps-short, ease-out);
}

.previous .label {
    left: 0.875rem;
    transform: none;
}

.player:focus-within {
    color: var(--quiet);
}

.paused .play,
button:focus-visible {
    color: var(--paper);
}

.skip:focus-visible .label {
    opacity: 1;
}

@media (any-hover: hover) {
    .player:hover {
        color: var(--quiet);
    }

    button:hover {
        color: var(--paper);
    }

    .skip:hover .label {
        opacity: 1;
    }
}

@media (prefers-reduced-motion: reduce) {
    .player,
    .label,
    button {
        transition: none;
    }

    .play {
        display: none;
    }
}

@media (max-aspect-ratio: 1/1) {
    .player {
        --name: 0.75rem;
        grid-template:
            'track track track track'
            'previous play next .' / auto auto auto minmax(0, 1fr);
    }

    .skip .label {
        bottom: calc(50% + 2.75rem + var(--name));
    }

    .track {
        margin-left: 0;
    }
}
</style>
