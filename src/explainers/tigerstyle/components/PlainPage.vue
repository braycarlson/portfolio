<template>
    <main class="plain">
        <header>
            <h1>{{ opening.name }}</h1>

            <section v-for="note in opening.steps" :key="note.name">
                <h2>{{ note.heading }}</h2>
                <p>{{ note.text }}</p>
            </section>

            <p class="reason">
                This browser can’t draw the pictures, so here are the words on their own. Turning
                on hardware acceleration in its settings usually brings the pictures back.
            </p>
        </header>

        <article v-for="page in rules" :key="page.id">
            <h2>{{ page.name }}</h2>

            <section v-for="note in page.steps" :key="note.name">
                <h3>{{ note.heading }}</h3>
                <p>{{ note.text }}</p>
            </section>
        </article>
    </main>
</template>

<script setup lang="ts">
import { at } from '@/explainers/engine/vector';
import { PAGES } from '../content';

const opening = at(PAGES, 0);
const rules = PAGES.slice(1);
</script>

<style scoped>
.plain {
    display: grid;
    gap: 5rem;
    margin: 0 auto;
    max-width: 44rem;
    padding: 5rem clamp(1.5rem, 4.6vw, 6rem);
}

h1 {
    font-size: clamp(2.6rem, 6vw, 4.6rem);
    font-weight: 660;
    letter-spacing: -0.03em;
    line-height: 1;
}

h2 {
    color: var(--brass);
    font-size: clamp(1.7rem, 2.9vw, 2.6rem);
    font-weight: 640;
    letter-spacing: -0.022em;
}

header h2 {
    color: var(--cream);
    font-size: 1.35rem;
    font-weight: 620;
    letter-spacing: 0;
}

section,
.reason {
    margin-top: 2rem;
}

h3 {
    font-size: 1.35rem;
    font-weight: 620;
}

p {
    color: var(--lilac);
    font-size: 1.15rem;
    line-height: 1.5;
    margin-top: 0.5rem;
}
</style>
