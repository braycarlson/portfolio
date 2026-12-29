<template>
    <nav class="tabs" aria-label="Steps">
        <div v-if="steps.length > 1" class="steps">
            <button
                v-for="(item, index) in steps"
                :key="item.name"
                type="button"
                :aria-current="index === step ? 'step' : undefined"
                @click="$emit('pick', index)"
            >
                {{ item.name }}
            </button>
        </div>

        <button
            v-if="after"
            class="after"
            type="button"
            @click="$emit('next')"
        >
            <span class="names">Next<span>: {{ after.name }}</span></span>
        </button>
    </nav>
</template>

<script setup lang="ts">
import type { Page, PageStep } from '../content';

defineProps<{ after: Page | null; step: number; steps: readonly PageStep[] }>();

defineEmits<{ next: []; pick: [step: number] }>();
</script>

<style scoped>
.tabs {
    display: flex;
    gap: clamp(1.1rem, 2.2vw, 2.4rem);
    height: round(up, 2.35rem, var(--device));
    justify-content: space-between;
    margin-top: round(clamp(0.3rem, 1.1vh, 0.8rem), var(--device));
}

.steps {
    display: flex;
    flex: none;
    gap: clamp(1rem, 5vw, 1.5rem);
}

button {
    border-bottom: 2px solid transparent;
    color: var(--sage);
    font-size: clamp(1rem, 1.1vw, 1.25rem);
    font-weight: 500;
    padding: 0.4rem 0;
    transition: border-color 0.3s ease, color 0.3s ease;
}

button:hover {
    color: var(--cream);
}

button[aria-current='step'] {
    border-color: var(--gold);
    color: var(--cream);
}

.after {
    color: var(--gold);
    margin-left: auto;
    min-width: 0;
}

.names {
    display: flex;
    flex-wrap: wrap;
    height: 1lh;
    justify-content: end;
    overflow: hidden;
    white-space: pre;
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .tabs {
        gap: clamp(1.1rem, 2.7vw, 1.6rem);
        height: round(up, 2.1rem, var(--device));
        margin-top: round(0.3rem, var(--device));
    }

    .steps {
        gap: clamp(0.8rem, 1.9vw, 1.1rem);
    }

    button {
        font-size: clamp(0.9rem, 1.65vw, 1rem);
        padding: 0.35rem 0;
    }
}

@media (prefers-reduced-motion: reduce) {
    button {
        transition: none;
    }
}
</style>
