<template>
    <div class="notes" :data-close="step === 0">
        <h1 class="name">{{ page.name }}</h1>

        <section
            v-for="(note, index) in page.steps"
            :key="note.name"
            class="note"
            :aria-hidden="index !== step"
            :data-shown="index === step"
        >
            <h2>{{ note.heading }}</h2>
            <p>{{ note.text }}</p>
        </section>

        <p class="spoken" aria-live="polite">{{ spoken }}</p>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { at } from '@/explainers/engine/vector';
import type { Page } from '../content';

const props = defineProps<{ page: Page; step: number }>();

const spoken = computed(() => {
    const { heading, text } = at(props.page.steps, props.step);

    return `${heading} ${text}`;
});
</script>

<style scoped>
.notes {
    display: grid;
}

.notes::before {
    animation: clear 2.6s ease 3.4s forwards;
    background: radial-gradient(closest-side, rgb(4 5 11 / 92%) 62%, transparent);
    content: '';
    inset: -5rem -8rem -8rem -10rem;
    position: absolute;
    transition: opacity 0.6s ease;
    z-index: -1;
}

.notes[data-close='false']::before {
    opacity: 0;
}

.name,
.spoken {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
}

.note {
    align-self: end;
    grid-area: 1 / 1;
    opacity: 0;
    transition: opacity 0.35s ease, visibility 0s 0.35s;
    visibility: hidden;
}

.note[data-shown='true'] {
    animation: arrive 0.9s ease 0.35s backwards;
    opacity: 1;
    transition: opacity 0.9s ease 0.35s;
    visibility: visible;
}

.note h2 {
    font-size: clamp(1.7rem, 2.9vw, 3.4rem);
    font-weight: 640;
    letter-spacing: -0.022em;
    line-height: 1.04;
    max-width: 11em;
    text-wrap: balance;
}

.note p {
    color: var(--lilac);
    font-size: clamp(1rem, 1.32vw, 1.5rem);
    font-weight: 420;
    line-height: 1.46;
    margin-top: 0.85em;
    text-wrap: pretty;
}

@keyframes arrive {
    from { opacity: 0; }
}

@keyframes clear {
    to { opacity: 0; }
}

@media (max-aspect-ratio: 1/1) {
    .notes::before {
        content: none;
    }

    .note h2 {
        font-size: clamp(1.7rem, 6vw, 3.4rem);
    }

    .note p {
        font-size: clamp(1rem, 2.6vw, 1.5rem);
        max-width: 34em;
    }
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .note {
        max-width: 33vw;
    }

    .note h2 {
        font-size: clamp(1.05rem, 2.25vw, 1.3rem);
        max-width: none;
    }

    .note p {
        font-size: clamp(0.75rem, 1.55vw, 0.9rem);
        line-height: 1.4;
        margin-top: 0.4em;
    }
}

@media (prefers-reduced-motion: reduce) {
    .notes::before {
        content: none;
    }

    .note,
    .note[data-shown='true'] {
        animation: none;
        transition: none;
    }
}
</style>
