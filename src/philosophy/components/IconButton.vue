<template>
    <component
        :is="href ? 'a' : 'button'"
        class="control"
        :href="href"
        :type="href ? undefined : 'button'"
        @mousedown.prevent
    >
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path :d="ICONS[icon]" />
        </svg>

        <span class="label">{{ label }}</span>
    </component>
</template>

<script setup lang="ts">
import { ICONS, type Icon } from '../icons';

defineProps<{
    href?: string;
    icon: Icon;
    label: string;
}>();
</script>

<style scoped>
.control {
    align-items: center;
    color: var(--quiet);
    display: inline-flex;
    height: var(--cell);
    justify-content: center;
    min-width: var(--cell);
    padding: 0;
    position: relative;
    text-decoration: none;
    transition: color 0.3s ease;
}

svg {
    fill: none;
    flex: none;
    height: var(--glyph);
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: var(--stroke);
    width: var(--glyph);
}

.label {
    background: rgb(var(--ground) / 82%);
    border-radius: 0.3em;
    color: var(--bright);
    font-size: var(--control-size);
    font-weight: var(--control-weight);
    line-height: 1.25;
    opacity: 0;
    padding: 0.3em 0.65em;
    pointer-events: none;
    position: absolute;
    right: 0;
    top: 100%;
    transition: opacity 0.2s var(--steps-short, ease);
    white-space: nowrap;
}

.control:focus-visible {
    color: var(--bright);
    outline-offset: -4px;
}

.control:focus-visible .label {
    opacity: 1;
}

@media (any-hover: hover) {
    .control:hover {
        color: var(--bright);
    }
}

@media (hover: hover) and (pointer: fine) {
    .control:hover .label {
        opacity: 1;
    }
}

@media (forced-colors: active) {
    .control {
        background: Canvas;
    }
}

@media (prefers-reduced-motion: reduce) {
    .control,
    .label {
        transition: none;
    }
}
</style>
