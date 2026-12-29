<template>
    <button
        class="sound"
        type="button"
        aria-keyshortcuts="m"
        :aria-label="label"
        @click="emit('toggle')"
        @mousedown.prevent
    >
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.5 9.25v5.5H6l5.5 4.75v-15L6 9.25z" />
            <path :d="audible ? WAVES : CROSS" />
        </svg>

        <span class="label" aria-hidden="true">{{ label }}</span>
    </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
    audible: boolean;
}>();

const emit = defineEmits<{
    toggle: [];
}>();

const CROSS = 'M16.5 9.5l5 5M21.5 9.5l-5 5';
const WAVES = 'M15.25 9a4.25 4.25 0 0 1 0 6M18 6.25a8.13 8.13 0 0 1 0 11.5';

const label = computed(() => (props.audible ? 'Turn the sound off' : 'Turn the sound on'));
</script>

<style scoped>
.sound {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    color: var(--mute-sky);
    transition: color 0.3s ease-out;
}

svg {
    width: 1.25rem;
    height: 1.25rem;
}

.label {
    position: absolute;
    top: 100%;
    right: 0.75rem;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s var(--steps-short, ease-out);
}

.sound:focus-visible {
    color: var(--paper);
}

.sound:focus-visible .label {
    opacity: 1;
}

@media (any-hover: hover) {
    .sound:hover {
        color: var(--paper);
    }

    .sound:hover .label {
        opacity: 1;
    }
}

@media (prefers-reduced-motion: reduce) {
    .sound,
    .label {
        transition: none;
    }
}
</style>
