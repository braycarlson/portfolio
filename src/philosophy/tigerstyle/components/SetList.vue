<template>
    <button
        class="opener"
        type="button"
        aria-haspopup="dialog"
        @click="open"
    >
        Set list
    </button>

    <dialog
        ref="dialog"
        class="list"
        aria-label="All the rules"
        @click.self="close"
        @keydown.stop
        @touchend.passive.stop
        @touchstart.passive.stop
        @wheel.passive.stop
    >
        <button class="closer" type="button" @click="close">Close</button>

        <button
            v-for="{ index, name } in find_pages(null)"
            :key="name"
            class="first"
            type="button"
            :aria-current="index === page ? 'page' : undefined"
            @click="pick(index)"
        >
            {{ name }}
        </button>

        <section v-for="part in PARTS" :key="part.id">
            <h2>{{ part.name }}</h2>

            <ol>
                <li v-for="{ index, name } in find_pages(part.id)" :key="name">
                    <button
                        type="button"
                        :aria-current="index === page ? 'page' : undefined"
                        @click="pick(index)"
                    >
                        {{ name }}
                    </button>
                </li>
            </ol>
        </section>
    </dialog>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { assert } from '@/assert';
import { PAGES, PARTS, type Part } from '../content';

defineProps<{ page: number }>();
const emit = defineEmits<{ pick: [page: number] }>();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');

function close(): void {
    dialog.value?.close();
}

function find_pages(
    part: Part | null,
): readonly { readonly index: number; readonly name: string }[] {
    assert(part === null || part.length > 0, 'a part has a name');

    const found = PAGES
        .map((page, index) => ({ index, name: page.name, part: page.part }))
        .filter((page) => page.part === part);
    assert(found.length > 0, 'every part has pages');

    return found;
}

function open(): void {
    dialog.value?.showModal();
}

function pick(page: number): void {
    assert(page < PAGES.length, 'there is no such page');

    close();
    emit('pick', page);
}
</script>

<style scoped>
.opener {
    color: var(--lilac);
    font-size: clamp(0.9rem, 1vw, 1.1rem);
    font-weight: 560;
    padding: 0.35rem 0;
    transition: color 0.3s ease;
}

.opener::before {
    background: radial-gradient(farthest-side at top left, rgb(4 5 11 / 78%), transparent);
    content: '';
    height: 15rem;
    left: 0;
    pointer-events: none;
    position: fixed;
    top: 0;
    width: 30rem;
    z-index: -1;
}

.closer:hover,
.opener:hover {
    color: var(--cream);
}

.opener:has(+ .list[open]) {
    opacity: 0;
}

.list {
    background: rgb(4 5 11 / 88%);
    border: 0;
    color: var(--cream);
    height: 100vh;
    inset: 0;
    max-height: none;
    max-width: none;
    overflow: auto;
    padding: clamp(4rem, 12vh, 9rem) clamp(1.5rem, 4.6vw, 6rem);
    position: fixed;
    width: 100vw;
}

.list[open] {
    align-content: start;
    animation: arrive 0.3s var(--steps-short, ease);
    display: grid;
    gap: 3rem clamp(2rem, 6vw, 8rem);
    grid-template-columns: repeat(3, auto);
    justify-content: start;
}

@keyframes arrive {
    from { opacity: 0; }
}

.list::backdrop {
    background: none;
}

.list h2 {
    color: var(--lilac);
    font-size: clamp(1rem, 1.32vw, 1.5rem);
    font-weight: 420;
    margin-bottom: 1.1rem;
}

.list ol {
    list-style: none;
    padding: 0;
}

.first {
    grid-column: 1 / -1;
    justify-self: start;
}

.first,
.list li button {
    font-size: clamp(1.4rem, 2vw, 2.3rem);
    font-weight: 640;
    letter-spacing: -0.018em;
    line-height: 1.16;
    padding: 0.28em 0;
    text-align: left;
    transition: color 0.2s ease;
}

.first:hover,
.first[aria-current='page'],
.list li button:hover,
.list li button[aria-current='page'] {
    color: var(--brass);
}

.closer {
    color: var(--lilac);
    font-size: clamp(0.9rem, 1vw, 1.1rem);
    font-weight: 560;
    left: clamp(1.5rem, 4.6vw, 6rem);
    padding: 0.35rem 0;
    position: fixed;
    top: clamp(1.25rem, 4vh, 2.75rem);
    transition: color 0.3s ease;
    z-index: 1;
}

.closer::before {
    background: linear-gradient(rgb(4 5 11 / 92%) 55%, transparent);
    content: '';
    height: clamp(3.6rem, 11vh, 7rem);
    inset: 0 0 auto;
    pointer-events: none;
    position: fixed;
    z-index: -1;
}

@media (max-width: 62rem) {
    .list[open] {
        grid-template-columns: repeat(2, auto);
    }
}

@media (max-width: 40rem) {
    .list[open] {
        grid-template-columns: auto;
    }
}

@media (prefers-reduced-motion: reduce) {
    .closer,
    .first,
    .list li button,
    .opener {
        transition: none;
    }

    .list[open] {
        animation: none;
    }
}
</style>
