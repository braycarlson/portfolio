<template>
    <dialog
        ref="dialog"
        class="scenes"
        aria-label="All scenes"
        tabindex="-1"
        @click.self="close"
        @close="emit('close')"
        @keydown.stop
        @touchend.passive.stop
        @touchstart.passive.stop
        @wheel.passive.stop
    >
        <IconButton
            class="closer"
            icon="close"
            label="Close the list"
            @click="close"
        />

        <a
            class="opening"
            :aria-current="opening.index === scene ? 'page' : undefined"
            :href="opening.href"
            @click.exact.prevent="pick(opening.index)"
        >{{ opening.name }}</a>

        <section v-for="{ entries, name } in groups" :key="entries[0]?.href">
            <h2 v-if="name">{{ name }}</h2>

            <ol :data-long="entries.length > LONG">
                <li v-for="entry in entries" :key="entry.href">
                    <a
                        :aria-current="entry.index === scene ? 'page' : undefined"
                        :href="entry.href"
                        @click.exact.prevent="pick(entry.index)"
                    >{{ entry.name }}</a>
                </li>
            </ol>
        </section>

        <footer>
            <h2>More stories</h2>
            <a v-for="{ href, name } in others" :key="href" :href="href">{{ name }}</a>
        </footer>
    </dialog>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { assert } from '@/assert';
import IconButton from './IconButton.vue';
import type { Outline } from '../outline';

const { outline, scene } = defineProps<{ outline: Outline; scene: number }>();
const emit = defineEmits<{ close: []; open: []; pick: [scene: number] }>();

const LONG = 8;

const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const { groups, opening, others } = outline;

function close(): void {
    dialog.value?.close();
}

function open(): void {
    assert(dialog.value !== null, 'the dialog is not in the document');

    const by_key = document.activeElement !== document.body;
    const current = dialog.value.querySelector<HTMLElement>('[aria-current]');
    emit('open');
    dialog.value.showModal();

    if (by_key) {
        current?.focus();
    } else {
        dialog.value.focus();
    }

    current?.scrollIntoView({ 'block': 'nearest' });
}

function pick(index: number): void {
    assert(index >= 0, 'the scene index is negative');

    close();
    emit('pick', index);
}

defineExpose({ open });
</script>

<style scoped>
.scenes {
    background: rgb(var(--ground));
    border: 0;
    border-radius: 0;
    color: var(--bright);
    height: 100%;
    inset: 0;
    max-height: none;
    max-width: none;
    outline: none;
    overflow: auto;
    overscroll-behavior: contain;
    padding: calc(var(--bar-top) + var(--cell) / 2 - 0.6 * var(--title-size)) max(24px, 4vw) 1.5rem;
    position: fixed;
    width: 100%;
}

.scenes[open] {
    align-content: start;
    animation: arrive 0.3s var(--steps-short, ease);
    display: flex;
    flex-wrap: wrap;
    gap: clamp(1rem, 4vh, 3rem) clamp(2rem, 5vw, 6rem);
}

.scenes::backdrop {
    background: none;
}

@keyframes arrive {
    from { opacity: 0; }
}

.closer {
    background: radial-gradient(closest-side, rgb(var(--ground)) 60%, transparent);
    position: fixed;
    right: var(--edge);
    top: var(--bar-top);
    z-index: 1;
}

section:not(:has(h2)) {
    flex-basis: 100%;
}

h2 {
    color: var(--quiet);
    font-family: inherit;
    font-size: var(--control-size);
    font-weight: var(--control-weight);
    letter-spacing: 0;
    line-height: 1.25;
}

section h2 {
    margin-bottom: 0.6rem;
}

ol {
    list-style: none;
    margin: 0;
    padding: 0;
}

a {
    color: inherit;
    display: block;
    font-family: var(--title-face);
    font-size: var(--entry-size);
    font-weight: var(--title-weight);
    letter-spacing: var(--title-spacing);
    line-height: 1.15;
    padding: 0.32em 0;
    scroll-margin: 12vh 0;
    text-decoration: none;
    transition: color 0.2s ease;
    width: fit-content;
}

.opening {
    font-size: var(--title-size);
    line-height: 1.2;
    margin-right: max(1.5 * var(--cell), 100% - 12em);
    padding: 0;
}

a[aria-current='page'] {
    color: var(--accent);
    text-decoration: underline var(--line);
    text-underline-offset: 0.24em;
}

footer {
    align-items: baseline;
    display: flex;
    flex-basis: 100%;
    flex-wrap: wrap;
    gap: 0 var(--gap);
}

footer a {
    font-family: inherit;
    font-size: var(--control-size);
    font-weight: var(--control-weight);
    letter-spacing: 0;
    line-height: 1.25;
    padding: 0.75em 0;
}

@media (any-hover: hover) {
    a:hover {
        color: var(--accent);
    }
}

@media (min-width: 48rem) {
    ol[data-long='true'] {
        column-gap: clamp(2rem, 5vw, 6rem);
        columns: 2;
    }
}

@media (max-width: 40rem) {
    .scenes[open] {
        flex-direction: column;
        flex-wrap: nowrap;
    }

    .opening {
        margin-right: var(--cell);
    }

    footer,
    section:not(:has(h2)) {
        flex-basis: auto;
    }
}

@media (prefers-reduced-motion: reduce) {
    .scenes[open] {
        animation: none;
    }

    a {
        transition: none;
    }
}
</style>
