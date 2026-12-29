<template>
    <button
        class="opener"
        type="button"
        aria-haspopup="dialog"
        @click="open"
    >
        All scenes
    </button>

    <dialog
        ref="dialog"
        class="list"
        aria-label="All scenes"
        @click.self="close"
        @keydown.stop
        @touchend.passive.stop
        @touchstart.passive.stop
        @wheel.passive.stop
    >
        <button class="closer" type="button" @click="close">Close</button>

        <div class="outer">
            <button
                v-for="{ index, name } in find_pages(null)"
                :key="name"
                type="button"
                :aria-current="index === page ? 'page' : undefined"
                @click="pick(index)"
            >
                {{ name }}
            </button>
        </div>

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

    return PAGES
        .map((page, index) => ({ index, name: page.name, part: page.part }))
        .filter((page) => page.part === part);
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
    border: 16px solid transparent;
    border-image: url('../frame.png') 8 fill / 16px;
    color: var(--sage);
    font-size: clamp(1rem, 1.1vw, 1.25rem);
    font-weight: 500;
    image-rendering: pixelated;
    line-height: 1;
    padding: 0 0.1rem;
    transition: color 0.3s ease;
}

.closer:hover,
.opener:hover {
    color: var(--cream);
}

.opener:has(+ .list[open]) {
    opacity: 0;
}

.list {
    background: rgb(9 43 43 / 93%);
    border: 0;
    color: var(--cream);
    height: 100vh;
    inset: 0;
    max-height: none;
    max-width: none;
    overflow: auto;
    padding: clamp(4rem, 11vh, 8rem) clamp(1.25rem, 4.2vw, 5.5rem);
    position: fixed;
    width: 100vw;
}

.list[open] {
    align-content: start;
    animation: arrive 0.3s var(--steps-short, ease);
    display: grid;
    gap: clamp(1.8rem, 5vh, 3rem) clamp(2rem, 4.4vw, 6rem);
    grid-template-columns: repeat(4, auto);
    justify-content: start;
}

@keyframes arrive {
    from { opacity: 0; }
}

.list::backdrop {
    background: none;
}

.list h2 {
    color: var(--sage);
    font-size: clamp(1.1rem, 1.35vw, 1.55rem);
    font-weight: 400;
    margin-bottom: 0.8rem;
}

.list ol {
    list-style: none;
    padding: 0;
}

.outer {
    display: flex;
    flex-wrap: wrap;
    gap: 0 clamp(2rem, 4.4vw, 6rem);
    grid-column: 1 / -1;
}

.outer button,
.list li button {
    font-family: var(--high);
    font-size: clamp(1.5rem, 1.9vw, 2.3rem);
    font-weight: 400;
    line-height: 1.1;
    padding: 0.24em 0;
    text-align: left;
    transition: color 0.2s ease;
}

.outer button:hover,
.outer button[aria-current='page'],
.list li button:hover,
.list li button[aria-current='page'] {
    color: var(--gold);
}

.closer {
    color: var(--sage);
    font-size: clamp(1rem, 1.15vw, 1.3rem);
    font-weight: 500;
    left: clamp(1.25rem, 4.2vw, 5.5rem);
    padding: 0.55rem 0;
    position: fixed;
    top: clamp(0.9rem, 3.4vh, 2.4rem);
    transition: color 0.3s ease;
    z-index: 1;
}

.closer::before {
    background: linear-gradient(rgb(9 43 43 / 96%) 55%, transparent);
    content: '';
    height: clamp(3.6rem, 10vh, 6.4rem);
    inset: 0 0 auto;
    pointer-events: none;
    position: fixed;
    z-index: -1;
}

@media (max-width: 68rem) {
    .list[open] {
        grid-template-columns: repeat(2, auto);
    }
}

@media (max-width: 36rem) {
    .list[open] {
        grid-template-columns: auto;
    }
}

@media (prefers-reduced-motion: reduce) {
    .closer,
    .list li button,
    .opener,
    .outer button {
        transition: none;
    }

    .list[open] {
        animation: none;
    }
}
</style>
