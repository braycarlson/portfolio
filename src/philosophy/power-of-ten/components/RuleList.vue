<template>
    <nav aria-label="The ten rules">
        <ol ref="list">
            <li v-for="(rule, index) in RULES" :key="rule.id">
                <a
                    :href="`#${rule.id}`"
                    @blur="emit('point', null)"
                    @focus="emit('point', index)"
                    @pointerenter="emit('point', index)"
                    @pointerleave="emit('point', null)"
                >
                    {{ rule.name }}
                </a>
            </li>
        </ol>
    </nav>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import type { Pair } from '@/philosophy/engine/vector';
import { assert } from '@/assert';
import { RULES } from '../content';

const emit = defineEmits<{
    point: [index: number | null];
}>();

const list = useTemplateRef<HTMLOListElement>('list');
const placed = new Map<number, string>();

function place(spots: readonly Pair[], active: number | null): void {
    assert(Array.isArray(spots), 'the positions are not an array');
    assert(active === null || active >= 0, 'the rule index is negative');

    const items = [...list.value?.children ?? []] as HTMLElement[];

    for (const [index, item] of items.entries()) {
        const spot = spots[index];

        if (!spot) continue;

        const x = spot[0].toFixed(1);
        const y = spot[1].toFixed(1);
        const key = `${x} ${y} ${index === active}`;

        if (placed.get(index) === key) continue;

        placed.set(index, key);
        item.style.setProperty('--x', x);
        item.style.setProperty('--y', y);
        item.classList.toggle('active', index === active);
    }
}

defineExpose({ place });
</script>

<style scoped>
ol {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0 1rem;
    font-size: 1.0625rem;
}

a {
    display: block;
    padding: 0.5rem 0;
    color: var(--quiet);
    line-height: 1.2;
    pointer-events: auto;
    text-decoration: none;
    text-shadow: 0 0 1.25em rgba(5, 8, 12, 0.7);
    transition: color 0.3s ease-out;
}

a:hover,
a:focus-visible,
.active a {
    color: var(--paper);
}

@media (min-width: 48rem) {
    ol {
        grid-template-columns: repeat(5, 1fr);
    }
}

@media (max-height: 44rem) and (max-aspect-ratio: 1/1) {
    a {
        padding: 0.3125rem 0;
    }
}

@media (max-width: 22rem) and (max-aspect-ratio: 1/1) {
    ol {
        gap: 0 0.75rem;
    }
}

@media (max-height: 30rem) and (min-aspect-ratio: 1/1) {
    ol {
        grid-template-columns: repeat(5, auto);
        justify-content: space-between;
    }

    a {
        padding: 0.375rem 0;
        font-size: 0.9375rem;
    }
}

@media (min-width: 62rem) and (min-aspect-ratio: 5/4) {
    li {
        position: fixed;
        top: 0;
        left: 0;
        width: min-content;
        transform: translate(calc(var(--x, -999) * 1px - 50%), calc(var(--y, -999) * 1px + 0.6rem));
        font-size: clamp(0.875rem, 1.24vw, 1.125rem);
        text-align: center;
    }

    a {
        padding: 0.5rem;
    }
}
</style>
