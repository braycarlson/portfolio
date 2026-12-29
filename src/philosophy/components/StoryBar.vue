<template>
    <nav class="bar" aria-label="Story">
        <template v-if="!plain">
            <IconButton
                icon="scenes"
                label="All scenes"
                aria-haspopup="dialog"
                @click="list?.open()"
            />

            <IconButton
                data-sound
                aria-keyshortcuts="m"
                :icon="on ? 'sound_on' : 'sound_off'"
                :label="on ? 'Turn off sound' : 'Turn on sound'"
                @click="emit('toggle')"
            />
        </template>

        <IconButton
            icon="close"
            label="Close the story"
            aria-keyshortcuts="Escape"
            :href="HOME"
        />

        <p v-if="failure" class="failure" role="alert">{{ failure }}</p>

        <SceneList
            v-if="!plain"
            ref="list"
            :outline="outline"
            :scene="scene"
            @close="emit('close')"
            @open="emit('open')"
            @pick="emit('pick', $event)"
        />
    </nav>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { use_shortcuts } from '../composables/use_shortcuts';
import { HOME } from '../stories';
import IconButton from './IconButton.vue';
import SceneList from './SceneList.vue';
import type { Outline } from '../outline';

const { on, plain } = defineProps<{
    failure?: string;
    on: boolean;
    outline: Outline;
    plain: boolean;
    scene: number;
}>();

const emit = defineEmits<{ close: []; open: []; pick: [scene: number]; toggle: [] }>();

const list = useTemplateRef<InstanceType<typeof SceneList>>('list');

function leave(): void {
    location.assign(HOME);
}

function toggle_sound(): void {
    if (!plain) emit('toggle');
}

use_shortcuts(window, { leave, toggle_sound });
</script>

<style scoped>
.bar {
    display: flex;
    isolation: isolate;
    position: fixed;
    right: var(--edge);
    top: var(--bar-top);
    z-index: 2;
}

.bar:has(dialog[open]) {
    opacity: 0;
}

.failure {
    background: rgb(var(--ground) / 82%);
    border-radius: 0.3em;
    color: var(--bright);
    font-size: var(--control-size);
    line-height: 1.25;
    margin: 0;
    padding: 0.3em 0.65em;
    position: absolute;
    right: 0;
    top: 100%;
    white-space: nowrap;
}
</style>
