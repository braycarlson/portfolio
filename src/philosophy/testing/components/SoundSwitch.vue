<template>
    <button
        class="switch"
        type="button"
        data-sound
        :data-on="on"
        @click="on ? $emit('stop') : $emit('start')"
    >
        <span ref="lantern" class="lantern" aria-hidden="true" />
        {{ on ? 'Turn off sound' : 'Turn on sound' }}
    </button>

    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { usePreferredReducedMotion, useRafFn } from '@vueuse/core';
import { ease } from '@/philosophy/engine/easing';

const { on, read_glow } = defineProps<{
    failure: string;
    on: boolean;
    read_glow: () => number;
}>();
defineEmits<{ start: []; stop: [] }>();

const FAINT = 0.004;
const FALLS = 3;
const RISES = 9;
const STEADY = 0.6;

const lantern = useTemplateRef<HTMLSpanElement>('lantern');
const motion = usePreferredReducedMotion();
let glow = 0;

useRafFn(({ delta }) => {
    const goal = motion.value === 'reduce' ? STEADY : read_glow();
    const next = on ? ease(glow, goal, goal > glow ? RISES : FALLS, delta / 1000) : 0;

    if (Math.abs(next - glow) < FAINT) return;

    glow = next;
    lantern.value?.style.setProperty('--glow', glow.toFixed(3));
});
</script>

<style scoped>
.switch {
    align-items: center;
    border: 16px solid transparent;
    border-image: url('../frame.png') 8 fill / 16px;
    color: var(--sage);
    display: flex;
    font-size: clamp(1rem, 1.1vw, 1.25rem);
    font-weight: 500;
    gap: 0.5em;
    image-rendering: pixelated;
    line-height: 1;
    padding: 0 0.1rem;
    transition: color 0.3s ease;
}

.switch:hover {
    color: var(--cream);
}

dialog[open] ~ .switch {
    opacity: 0;
}

.lantern {
    --glow: 0;

    background: var(--sage);
    height: 0.6em;
    opacity: 0.5;
    width: 0.5em;
}

.switch[data-on='true'] .lantern {
    background: var(--gold);
    box-shadow: 0 0 calc(0.2em + 0.9em * var(--glow)) var(--gold);
    opacity: calc(0.7 + 0.3 * var(--glow));
}

.failure {
    border: 16px solid transparent;
    border-image: url('../frame.png') 8 fill / 16px;
    font-size: clamp(1rem, 1.1vw, 1.25rem);
    image-rendering: pixelated;
    line-height: 1;
}

@media (prefers-reduced-motion: reduce) {
    .switch {
        transition: none;
    }
}
</style>
