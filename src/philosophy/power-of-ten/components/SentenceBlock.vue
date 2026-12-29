<template>
    <div class="sentences">
        <p
            v-for="(item, index) in steps"
            :id="`sentence-${index}`"
            :key="item.name"
            class="sentence"
            :class="{ shown: index === step }"
        >
            <CodeText :text="item.sentence" />
        </p>
    </div>
</template>

<script setup lang="ts">
import CodeText from './CodeText.vue';
import type { PageStep } from '../content';

defineProps<{
    step: number;
    steps: readonly PageStep[];
}>();
</script>

<style scoped>
.sentences {
    display: grid;
    align-items: end;
    min-height: min(7.65rem, 7.8vw);
    animation: arrive 0.7s 0.15s var(--steps-medium, ease-out) backwards;
}

.sentence {
    grid-area: 1 / 1;
    font-weight: 330;
    font-size: clamp(1.4375rem, 1.5vmin + 0.86vw, 2.25rem);
    line-height: 1.28;
    letter-spacing: -0.006em;
    text-shadow: 0 0 0.35em rgba(5, 8, 12, 0.8), 0 0 1em rgba(5, 8, 12, 0.8);
    text-wrap: balance;
    visibility: hidden;
    opacity: 0;
    transition: opacity 0.35s var(--steps-short, ease-out), visibility 0s 0.35s;
}

.shown {
    visibility: visible;
    opacity: 1;
    transition: opacity 0.5s var(--steps-medium, ease-out) 0.2s, visibility 0s;
}

@media (prefers-reduced-motion: reduce) {
    .sentences {
        animation: none;
    }

    .sentence,
    .shown {
        transition: none;
    }
}

@media (max-width: 22rem) and (max-aspect-ratio: 1/1) {
    .sentence {
        font-size: 1.25rem;
    }
}

@media (max-height: 30rem) and (min-aspect-ratio: 1/1) {
    .sentence {
        font-size: 1.3125rem;
    }
}
</style>
