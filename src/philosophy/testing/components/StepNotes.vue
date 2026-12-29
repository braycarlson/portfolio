<template>
    <div ref="notes" class="notes" :style="{ '--tall': `${tall}px` }">
        <h1 class="spoken">{{ page.name }}</h1>
        <div ref="ruler" class="ruler" />

        <section
            v-for="({ heading, height, text }, index) in fitted"
            :id="`step-${index}`"
            :key="index"
            class="note"
            :aria-hidden="index !== step"
            :data-shown="index === step"
            :style="{ height: `${height}px` }"
        >
            <h2 :style="place(heading)"><SpokenLines :lines="heading.lines" /></h2>

            <p class="text" :style="place(text)">
                <SpokenLines :lines="text.lines">
                    <span v-if="goes_on" class="end" :data-over="talk.is_over.value" />
                </SpokenLines>
            </p>
        </section>
    </div>
</template>

<script setup lang="ts">
import {
    computed,
    onBeforeUnmount,
    useTemplateRef,
    watch,
    watchPostEffect,
    type CSSProperties,
} from 'vue';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import SpokenLines from './SpokenLines.vue';
import { use_room } from '../composables/use_room';
import type { Talk } from '../composables/use_speech';
import { PAGES, type Page } from '../content';
import { Typesetter, type Block } from '../typesetter';
import { can_hide, hide_unsaid, show_unsaid } from '../unsaid';

const { page, step, talk } = defineProps<{
    goes_on: boolean;
    page: Page;
    step: number;
    talk: Talk;
}>();

const emit = defineEmits<{ fit: [] }>();

const STEPS = Object.freeze(PAGES.flatMap(({ steps }) => steps));

const notes = useTemplateRef<HTMLElement>('notes');
const typesetter = new Typesetter();
const room = use_room(useTemplateRef<HTMLElement>('ruler'), typesetter);
const usual = computed(() => (room.value ? typesetter.find_tall(STEPS, room.value) : 0));

const fitted = computed(() => {
    const { value } = room;

    if (!value) return [];
    return page.steps.map((item) => typesetter.fit_step(item, value, usual.value));
});

const tall = computed(() => Math.max(usual.value, ...fitted.value.map(({ height }) => height)));

function find_lines(shown: HTMLElement): readonly Text[] {
    const note = at(shown.querySelectorAll('section'), step);

    return [...note.querySelectorAll('.line')]
        .map(({ firstChild }) => firstChild)
        .filter((line) => line instanceof Text);
}

function place({ leading, size, top }: Block): CSSProperties {
    assert(leading >= size, 'the line height is less than the font size');

    return { fontSize: `${size}px`, lineHeight: `${leading}px`, top: `${top}px` };
}

watch(room, () => { emit('fit'); }, { flush: 'post' });

watchPostEffect(() => {
    if (!notes.value) return;
    if (!can_hide()) return;
    if (fitted.value.length === 0) return;

    hide_unsaid(find_lines(notes.value), talk.letters.value);
});

onBeforeUnmount(show_unsaid);
</script>

<style scoped>
.notes {
    display: grid;
    min-height: round(up, var(--tall), var(--device));
    position: relative;
}

.ruler {
    --scale: 1.55;

    font-size: clamp(1.12rem, 1.3vw, 1.4rem);
    left: 0;
    position: absolute;
    right: 0;
    top: 0;
    visibility: hidden;
}

.note {
    grid-area: 1 / 1;
    position: relative;
    visibility: hidden;
}

.note[data-shown='true'] {
    visibility: visible;
}

.note h2,
.text {
    left: 0;
    position: absolute;
}

.note h2 {
    font-family: var(--high);
    font-weight: var(--high-weight);
}

.text {
    color: var(--sage);
}

.end {
    position: relative;
}

.end[data-over='true']::after {
    animation: bob 0.9s steps(1) infinite;
    background: url('../narrator/arrow.png') 0 0 / 100% 100%;
    content: '';
    height: calc(8 * var(--pixel));
    left: 0.45em;
    position: absolute;
    top: 0.35em;
    width: calc(9 * var(--pixel));
}

@keyframes bob {
    50% { translate: 0 var(--pixel); }
}

@media (max-width: 40rem), (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .ruler {
        --scale: 1.36;

        height: calc(100 * var(--pixel));
        padding-left: calc(97 * var(--pixel) + 0.8rem);
    }
}

@media (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .ruler {
        font-size: clamp(0.94rem, 1.75vw, 1.05rem);
    }
}

@media (max-height: 20rem), (max-height: 27rem) and (max-aspect-ratio: 1/1) {
    .notes {
        min-height: 0;
    }

    .ruler {
        height: 0;
        padding-left: 0;
    }
}

@media (prefers-reduced-motion: reduce) {
    .end[data-over='true']::after {
        animation: none;
    }
}
</style>
