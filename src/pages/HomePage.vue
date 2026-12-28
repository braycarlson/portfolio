<template>
    <div>
        <HeroSection @navigate="on_navigate" />
        <AboutSection @navigate_project="on_navigate_project" />
        <PhilosophySection />
        <ProjectSection />
        <CtaBar />
    </div>
</template>

<script setup lang="ts">
import { assert } from '@/assert';
import CtaBar from '@/components/home/CtaBar.vue';
import HeroSection from '@/components/home/HeroSection.vue';
import PhilosophySection from '@/components/home/PhilosophySection.vue';
import ProjectSection from '@/components/home/ProjectSection.vue';
import AboutSection from '@/components/home/AboutSection.vue';
import { use_project_highlight } from '@/composables/use_project_highlight';
import { use_smooth_scroll } from '@/composables/use_smooth_scroll';

const HIGHLIGHT_DELAY_MS = 1300;

const { scroll_to } = use_smooth_scroll();
const { highlight } = use_project_highlight();

function on_navigate(hash: string): void {
    assert(hash.length > 0, 'on_navigate received an empty hash');

    const target = document.getElementById(hash);
    if (target) scroll_to(target);
}

function on_navigate_project(name: string): void {
    assert(name.length > 0, 'on_navigate_project received an empty project name');

    const target = document.getElementById('projects');

    if (target) {
        scroll_to(target);

        setTimeout(() => {
            highlight(name);
        }, HIGHLIGHT_DELAY_MS);
    }
}
</script>
