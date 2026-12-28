<template>
    <div class="narrator">
        <div class="glade">
            <div
                class="portrait"
                role="img"
                :aria-label="NARRATOR.picture"
                :style="{
                    '--lids': LIDS.indexOf(talk.lids.value),
                    '--mouth': MOUTHS.indexOf(talk.mouth.value),
                }"
            />
        </div>

        <p class="plate">{{ NARRATOR.name }}</p>
    </div>
</template>

<script setup lang="ts">
import type { Talk } from '../composables/use_speech';
import { NARRATOR } from '../content';
import { LIDS, MOUTHS } from '../speech';

defineProps<{ talk: Talk }>();
</script>

<style scoped>
.narrator {
    --tall: 140;

    bottom: 0;
    left: 0;
    position: absolute;
    top: 0;
    width: calc(106 * var(--pixel));
    z-index: 1;
}

.glade {
    background: #235f64 url('../narrator/glade.webp');
    background-position: calc(-1 * var(--pixel)) calc(-11 * var(--pixel));
    background-size: calc(100 * var(--pixel)) auto;
    inset: calc(4 * var(--pixel));
    position: absolute;
}

.glade::after {
    border: calc(9 * var(--pixel)) solid transparent;
    border-image: url('../narrator/window.png') 9 / calc(9 * var(--pixel));
    content: '';
    inset: calc(-4 * var(--pixel));
    position: absolute;
}

.portrait {
    --lids: 0;
    --mouth: 0;

    bottom: var(--pixel);
    left: var(--pixel);
    overflow: hidden;
    position: absolute;
    top: max(-12 * var(--pixel), 100% - (var(--tall) + 1) * var(--pixel));
    width: calc(96 * var(--pixel));
    z-index: 1;
}

.portrait::before {
    background: url('../narrator/portrait.webp') 0 0 / 500px calc(3px * var(--tall));
    background-position: calc(-2px - 100px * var(--mouth)) calc(-1px * var(--lids) * var(--tall));
    content: '';
    display: block;
    height: calc(1px * var(--tall));
    transform: scale(var(--scale));
    transform-origin: 0 0;
    width: 96px;
}

.narrator::before,
.narrator::after {
    background-size: 100% 100%;
    content: '';
    position: absolute;
    z-index: 2;
}

.narrator::before {
    background-image: url('../narrator/ivy-high.webp');
    height: calc(24 * var(--pixel));
    left: calc(-3 * var(--pixel));
    top: calc(-3 * var(--pixel));
    width: calc(22 * var(--pixel));
}

.narrator::after {
    background-image: url('../narrator/ivy-low.webp');
    bottom: calc(-3 * var(--pixel));
    height: calc(25 * var(--pixel));
    right: calc(-3 * var(--pixel));
    width: calc(20 * var(--pixel));
}

.plate {
    bottom: calc(-1 * var(--pixel));
    left: 0;
    margin-inline: auto;
    position: absolute;
    right: 0;
    width: max-content;
    z-index: 2;
}

@media (max-width: 40rem), (max-height: 34rem) and (min-aspect-ratio: 1/1) {
    .narrator {
        bottom: auto;
        height: calc(106 * var(--pixel));
    }
}
</style>
