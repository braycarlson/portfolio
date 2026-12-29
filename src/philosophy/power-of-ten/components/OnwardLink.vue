<template>
    <a
        class="onward"
        :class="{ lit, named }"
        :aria-label="named ? undefined : `Next: ${label}`"
        :href="href"
    >
        <span class="label">{{ label }}</span>

        <svg viewBox="0 0 48 24" aria-hidden="true">
            <path d="M1 12h46M39.5 5 47 12l-7.5 7" />
        </svg>
    </a>
</template>

<script setup lang="ts">
defineProps<{
    href: string;
    label: string;
    lit: boolean;
    named: boolean;
}>();
</script>

<style scoped>
.onward {
    display: flex;
    align-items: center;
    gap: 1.125rem;
    min-height: 2.75rem;
    color: var(--mute);
    text-decoration: none;
    transition: color 0.4s ease-out;
}

svg {
    width: 2.5rem;
    height: 1.25rem;
}

.label {
    position: absolute;
    right: calc(100% + 1.125rem);
    padding-top: 0.25rem;
    opacity: 0;
    pointer-events: none;
    translate: 0.5rem;
    transition: opacity 0.3s var(--steps-short, ease-out), translate 0.3s ease-out;
}

.lit,
.onward:focus-visible {
    color: var(--paper);
}

.named .label {
    position: static;
    pointer-events: auto;
}

.named .label,
.onward:focus-visible .label {
    opacity: 1;
    translate: none;
}

@media (any-hover: hover) {
    .onward:hover {
        color: var(--paper);
    }

    .onward:hover .label {
        opacity: 1;
        translate: none;
    }
}

@media (prefers-reduced-motion: reduce) {
    .onward,
    .label {
        transition: none;
    }
}
</style>
