<template>
    <header class="header" :class="page.kind">
        <h1>{{ page.name }}</h1>
        <p><CodeText :text="page.lead" /></p>
        <p v-if="note">{{ note }}</p>

        <p v-if="page.links.length > 0" class="links">
            <a v-for="link in page.links" :key="link.href" :href="link.href">{{ link.label }}</a>
        </p>
    </header>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { at } from '@/philosophy/engine/vector';
import CodeText from './CodeText.vue';
import type { Page } from '../content';

const props = defineProps<{
    page: Page;
}>();

const note = computed(() => {
    const { kind, steps } = props.page;

    return kind === 'rule' ? '' : at(steps, 0).sentence;
});
</script>

<style scoped>
.header {
    width: min(100%, 34rem);
    animation: arrive 0.7s var(--steps-medium, ease-out);
}

.opening,
.closing {
    width: min(100%, 46rem);
}

h1 {
    margin-left: -0.025em;
    font-size: clamp(2.75rem, 5vmin + 1.45vw, 5rem);
}

p {
    max-width: 34rem;
    margin-top: 1.4375rem;
    color: var(--quiet);
    text-wrap: balance;
}

.opening p + p,
.closing p + p {
    margin-top: 0.5rem;
}

.links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.75rem;
}

.links a {
    padding: 0.5rem 0;
    text-decoration-color: var(--mute);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.3em;
    transition: color 0.3s ease-out;
}

.links a:hover {
    color: var(--paper);
}

@media (prefers-reduced-motion: reduce) {
    .header {
        animation: none;
    }

    .links a {
        transition: none;
    }
}

@media (max-height: 30rem) and (min-aspect-ratio: 1/1) {
    .opening,
    .closing {
        width: 48vw;
    }

    .rule {
        text-shadow: 0 0 0.35em rgba(5, 8, 12, 0.8), 0 0 1em rgba(5, 8, 12, 0.8);
    }

    .opening p + p,
    .closing p + p {
        margin-top: 0.25rem;
    }

    h1 {
        font-size: 2.25rem;
    }

    p {
        margin-top: 0.5rem;
        font-size: 0.9375rem;
        line-height: 1.4;
    }
}

@media (max-width: 40rem) {
    p {
        margin-top: 0.625rem;
    }
}

@media (max-width: 24rem) and (max-aspect-ratio: 1/1) {
    h1 {
        font-size: 2.5rem;
    }

    .opening h1 {
        font-size: 2.375rem;
    }
}

@media (max-width: 22rem) and (max-aspect-ratio: 1/1) {
    h1 {
        font-size: 2.25rem;
    }

    .opening h1 {
        font-size: 2rem;
    }

    p {
        margin-top: 0.5rem;
        font-size: 0.9375rem;
        line-height: 1.4;
    }
}
</style>
