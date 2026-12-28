<template>
    <main ref="plain" class="plain" tabindex="-1">
        <template v-for="page in PAGES" :key="page.id">
            <section :id="page.id">
                <component :is="page.kind === 'opening' ? 'h1' : 'h2'">{{ page.name }}</component>
                <p class="lead"><CodeText :text="page.lead" /></p>

                <p v-if="page.kind === 'opening'" class="lead">
                    This browser can’t draw the animations, so here are the words on their own.
                    Turning on hardware acceleration in its settings usually brings the
                    animations back.
                </p>

                <template v-if="page.kind === 'rule'">
                    <template v-for="step in page.steps" :key="step.name">
                        <p class="picture">{{ step.picture }}</p>
                        <p class="sentence"><CodeText :text="step.sentence" /></p>
                    </template>
                </template>

                <p v-if="page.links.length > 0" class="links">
                    <a v-for="link in page.links" :key="link.href" :href="link.href">
                        {{ link.label }}
                    </a>
                </p>
            </section>
        </template>
    </main>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import CodeText from './CodeText.vue';
import { PAGES } from '../content';

const plain = useTemplateRef<HTMLElement>('plain');

onMounted(() => { plain.value?.focus(); });
</script>

<style scoped>
.plain {
    height: 100%;
    overflow: auto;
    outline: none;
    padding: var(--head) var(--side);
}

section {
    max-width: 38rem;
    margin: 0 auto 4.5rem;
}

h1 {
    font-size: clamp(2.75rem, 8vw, 4.5rem);
}

h2 {
    font-size: clamp(2rem, 6vw, 3rem);
}

.lead {
    margin-top: 1rem;
    color: var(--quiet);
}

.picture {
    margin-top: 1.75rem;
    color: var(--quiet);
}

.sentence {
    margin-top: 0.375rem;
    font-size: 1.375rem;
    line-height: 1.3;
}

.links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.75rem;
    margin-top: 1rem;
}
</style>
