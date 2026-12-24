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
            :data-ready="step === steps.length - 1"
            @click="$emit('next')"
        >
            Next: {{ after.name }}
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
    flex-wrap: wrap;
    gap: 0.6rem clamp(1.9rem, 2.4vw, 2.5rem);
    margin-top: clamp(1.5rem, 3.6vh, 2.6rem);
    pointer-events: auto;
}

.steps {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.5rem;
}

button {
    border-bottom: 3px solid transparent;
    color: var(--lilac);
    font-size: clamp(0.9rem, 1vw, 1.1rem);
    font-weight: 560;
    opacity: 0.72;
    padding: 0.35rem 0;
    transition: border-color 0.3s ease, color 0.3s ease, opacity 0.3s ease;
}

button:hover {
    opacity: 1;
}

button[aria-current='step'] {
    border-color: var(--brass);
    color: var(--cream);
    opacity: 1;
}

.after[data-ready='true'] {
    color: var(--cream);
    opacity: 1;
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .tabs {
        gap: 0.2rem clamp(1.1rem, 2.7vw, 1.6rem);
        margin-top: 0.6rem;
    }

    .steps {
        gap: 0.2rem clamp(0.8rem, 1.9vw, 1.1rem);
    }

    button {
        font-size: clamp(0.75rem, 1.45vw, 0.85rem);
    }
}

@media (prefers-reduced-motion: reduce) {
    button {
        transition: none;
    }
}
</style>
