<template>
    <span
        v-for="({ indent, words }, index) in lines"
        :key="index"
        class="line"
        :style="{ paddingLeft: `${indent}px` }"
    >{{ words }}<slot v-if="index === lines.length - 1" /></span>
</template>

<script setup lang="ts">
import type { Line } from '../typesetter';

defineProps<{ lines: readonly Line[] }>();
</script>

<style scoped>
.line {
    display: inline-block;
    vertical-align: top;
    white-space: pre;
    width: 100%;
}

.line::highlight(unsaid) {
    color: transparent;
}
</style>
