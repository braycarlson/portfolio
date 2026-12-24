<template>
    <button
        class="switch"
        type="button"
        data-sound
        :data-invites="invites"
        :data-on="on"
        @click="on ? $emit('stop') : $emit('start')"
    >
        <span ref="ember" class="ember" aria-hidden="true" />
        {{ on ? 'Turn off sound' : 'Turn on sound' }}
    </button>

    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { usePreferredReducedMotion, useRafFn } from '@vueuse/core';
import { ease } from '@/explainers/engine/easing';

const { on, read_glow } = defineProps<{
    failure: string;
    invites: boolean;
    on: boolean;
    read_glow: () => number;
}>();
defineEmits<{ start: []; stop: [] }>();
const ember = useTemplateRef<HTMLSpanElement>('ember');
const motion = usePreferredReducedMotion();
let glow = 0;

useRafFn(({ delta }) => {
    const goal = motion.value === 'reduce' ? 0.5 : read_glow();
    const next = on ? ease(glow, goal, goal > glow ? 18 : 5, delta / 1000) : 0;

    if (Math.abs(next - glow) < 0.004) return;

    glow = next;
    ember.value?.style.setProperty('--glow', glow.toFixed(3));
});
</script>

<style scoped>
.switch {
    color: var(--lilac);
    font-size: clamp(0.9rem, 1vw, 1.1rem);
    font-weight: 560;
    padding: 0.35rem 0;
    transition: color 0.3s ease;
}

.switch:hover,
.switch[data-invites='true'] {
    color: var(--cream);
}

dialog[open] ~ .switch {
    opacity: 0;
}

.ember {
    --glow: 0;

    background: var(--lilac);
    border-radius: 50%;
    display: inline-block;
    height: 0.5em;
    margin-right: 0.5em;
    opacity: 0.45;
    vertical-align: 0.06em;
    width: 0.5em;
}

.switch[data-invites='true'] .ember {
    animation: smolder 4.6s ease-in-out infinite;
    background: var(--brass);
}

.switch[data-on='true'] .ember {
    animation: none;
    background: var(--brass);
    box-shadow: 0 0 calc(0.25em + 0.95em * var(--glow)) rgb(255 158 84 / 85%);
    opacity: calc(0.6 + 0.4 * var(--glow));
}

.failure {
    color: var(--cream);
    font-size: clamp(0.9rem, 1vw, 1.1rem);
    padding: 0.35rem 0;
}

@keyframes smolder {
    0%,
    100% {
        box-shadow: 0 0 0.15em rgb(255 158 84 / 40%);
        opacity: 0.5;
    }

    50% {
        box-shadow: 0 0 0.8em rgb(255 158 84 / 80%);
        opacity: 1;
    }
}

@media (prefers-reduced-motion: reduce) {
    .switch {
        transition: none;
    }

    .switch[data-invites='true'] .ember {
        animation: none;
        opacity: 0.8;
    }
}
</style>
