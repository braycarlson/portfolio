<template>
    <nav ref="tabs" class="tabs" aria-label="Steps">
        <slot />

        <div v-if="steps.length > 1" class="steps">
            <button
                v-for="(item, index) in steps"
                :key="item.name"
                class="step"
                type="button"
                :aria-current="index === step ? 'step' : undefined"
                :aria-describedby="`step-${index}`"
                @click="emit('pick', index)"
                @mousedown.prevent
            >
                {{ item.name }}
            </button>
        </div>

        <a
            class="next"
            :data-lit="lit"
            :href="next.href"
            @click.exact="follow"
            @mousedown.prevent
        >
            <span class="words">{{ next.kind }}<span>: {{ next.name }}</span></span>
        </a>
    </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { assert } from '@/assert';
import { is_lit, type Next } from '../outline';

const { ended, next, step, steps } = defineProps<{
    ended?: boolean;
    next: Next;
    step: number;
    steps: readonly { readonly name: string }[];
}>();

const emit = defineEmits<{ next: []; pick: [step: number] }>();

const tabs = useTemplateRef<HTMLElement>('tabs');

const lit = computed(() => ended || is_lit(next, step, steps.length));

function follow(event: MouseEvent): void {
    assert(next.href.length > 0, 'the link of the next scene is empty');

    if (next.kind === 'Next story') return;

    event.preventDefault();
    emit('next');
}

async function follow_step(): Promise<void> {
    const focused = document.activeElement?.closest('.step') ?? null;

    if (!focused) return;

    await nextTick();
    tabs.value?.querySelector<HTMLElement>('[aria-current]')?.focus();
}

watch(() => [step, steps], follow_step);
</script>

<style scoped>
.tabs {
    align-items: center;
    display: flex;
    font-size: var(--control-size);
    font-weight: var(--control-weight);
    gap: 0 calc(1.25 * var(--gap));
    line-height: 1.25;
    pointer-events: none;
}

.steps {
    display: flex;
    flex: none;
    gap: 0 var(--gap);
    pointer-events: auto;
}

.step,
.next {
    padding: 0.4rem 0;
    transition: color 0.3s ease;
}

.step {
    color: var(--quiet);
    position: relative;
    white-space: nowrap;
}

.step::after {
    background: var(--accent);
    bottom: 0;
    content: '';
    height: var(--line);
    left: 0;
    opacity: 0;
    position: absolute;
    right: 0;
    transform: scaleX(var(--played, 1));
    transform-origin: left;
}

.step[aria-current='step'] {
    color: var(--bright);
}

.step[aria-current='step']::after {
    opacity: 1;
}

.next {
    color: var(--mute);
    margin-left: auto;
    min-width: 0;
    pointer-events: auto;
    text-decoration: none;
}

.next[data-lit='true'],
.next:focus-visible {
    color: var(--bright);
}

.words {
    display: flex;
    flex-wrap: wrap;
    height: 1lh;
    justify-content: end;
    overflow: hidden;
    white-space: pre;
}

@media (any-hover: hover) {
    .next:hover,
    .step:hover {
        color: var(--bright);
    }
}

@media (forced-colors: active) {
    .step {
        --accent: Highlight;
        --bright: CanvasText;
        --quiet: CanvasText;
        background-color: Canvas;
        forced-color-adjust: none;
    }

    .step::after {
        bottom: 3px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .next,
    .step {
        transition: none;
    }
}
</style>
