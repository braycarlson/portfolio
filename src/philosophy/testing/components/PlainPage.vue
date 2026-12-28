<template>
    <main class="plain">
        <header>
            <h1>{{ opening.name }}</h1>

            <section v-for="note in opening.steps" :key="note.name">
                <p>{{ note.text }}</p>
            </section>

            <p class="reason">
                This browser can’t draw the pictures, so here are the words on their own. Turning
                on hardware acceleration in its settings usually brings the pictures back.
            </p>
        </header>

        <article v-for="page in others" :key="page.id">
            <h2>{{ page.name }}</h2>

            <section v-for="note in page.steps" :key="note.name">
                <h3>{{ note.heading }}</h3>
                <p>{{ note.text }}</p>
            </section>
        </article>
    </main>
</template>

<script setup lang="ts">
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';

const opening = at(PAGES, 0);
const others = PAGES.slice(1);
</script>

<style scoped>
.plain {
    display: grid;
    gap: 5rem;
    margin: 0 auto;
    max-width: 44rem;
    padding: 5rem clamp(1.25rem, 4.2vw, 5.5rem);
}

h1,
h2,
h3 {
    font-family: var(--high);
    font-weight: 400;
}

h1 {
    font-size: clamp(3rem, 8vw, 5.6rem);
    line-height: 0.95;
}

h2 {
    color: var(--gold);
    font-size: clamp(2.1rem, 4vw, 3.2rem);
    line-height: 1;
}

section,
.reason {
    margin-top: 1.8rem;
}

h3 {
    font-size: 1.75rem;
    line-height: 1.1;
}

p {
    color: var(--sage);
    font-size: 1.3rem;
    line-height: 1.42;
    margin-top: 0.4rem;
}
</style>
