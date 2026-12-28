<template>
    <ScrollProgress />
    <div class="ambient" aria-hidden="true">
        <canvas ref="ambient" class="ambient-canvas" :class="{ drawn }" />
    </div>
    <NavBar />
    <router-view v-slot="{ Component }">
        <transition
            name="page-fade"
            mode="out-in"
            @before-enter="scroll_to_top"
        >
            <component :is="Component" />
        </transition>
    </router-view>
    <PageFooter />
</template>

<script setup lang="ts">
import { ref } from 'vue';
import NavBar from '@/components/layout/NavBar.vue';
import PageFooter from '@/components/layout/PageFooter.vue';
import ScrollProgress from '@/components/layout/ScrollProgress.vue';
import { use_ambient_canvas } from '@/composables/use_ambient_canvas';

const ambient = ref<HTMLCanvasElement | null>(null);
const { drawn } = use_ambient_canvas(ambient);

function scroll_to_top(): void {
    window.scrollTo({ top: 0, behavior: 'instant' });
}
</script>

<style>
.ambient {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
}

.ambient-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100lvh;
    opacity: 0;
    transition: opacity 0.5s ease;
}

.ambient-canvas.drawn {
    opacity: 1;
}
</style>
