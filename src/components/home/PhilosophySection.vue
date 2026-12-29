<template>
    <section
        id="philosophy"
        ref="element"
        class="section-shell"
        :class="{ visible }"
    >
        <div class="section-shell-inner section-shell-inner--wide section-reveal-inner">
            <h2 class="section-lead philosophy-lead">Philosophies, told as stories.</h2>

            <div ref="grid" class="philosophy-grid" :class="{ near }">
                <a
                    v-for="philosophy in PHILOSOPHIES"
                    :key="philosophy.href"
                    :href="philosophy.href"
                    class="philosophy-card"
                    :style="{ '--art': `url(${philosophy.art})`, '--paint': philosophy.paint }"
                >
                    <span class="philosophy-art" aria-hidden="true" />

                    <span class="philosophy-words">
                        <span class="philosophy-name">{{ philosophy.name }}</span>
                        <span class="philosophy-text">{{ philosophy.text }}</span>
                    </span>
                </a>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { useIntersectionObserver } from '@vueuse/core';
import hunt from '@/assets/images/hunt.avif';
import hunt_paint from '@/assets/images/hunt_paint.avif?no-inline';
import power_of_ten from '@/assets/images/power_of_ten.avif';
import tigerstyle from '@/assets/images/tigerstyle.avif';
import { use_scroll_reveal } from '@/composables/use_scroll_reveal';
import { prefetch_pages } from '@/prefetch';

interface Philosophy {
    readonly art: string;
    readonly href: string;
    readonly name: string;
    readonly paint: string;
    readonly text: string;
}

const ART_MARGIN = '600px';

const PHILOSOPHIES: readonly Philosophy[] = Object.freeze([
    {
        art: power_of_ten,
        href: '/power-of-ten/',
        name: 'The Power of Ten',
        paint: paint_glow('#7fa6dc'),
        text: 'NASA’s ten rules for code that must never fail, as a ball on ten stepping stones.',
    },
    {
        art: tigerstyle,
        href: '/tigerstyle/',
        name: 'TigerStyle',
        paint: paint_glow('#a585f2'),
        text: 'TigerBeetle’s fifteen rules for writing software, as one night in a jazz club.',
    },
    {
        art: hunt,
        href: '/testing/',
        name: 'The Hunt',
        paint: `url(${hunt_paint}) center / cover`,
        text: 'How I test software, as a journey with two cats that hunt bugs.',
    },
]);

const { element, visible } = use_scroll_reveal();
const grid = useTemplateRef<HTMLDivElement>('grid');
const near = ref(false);

const { stop } = useIntersectionObserver(
    grid,
    ([entry]) => {
        if (!entry?.isIntersecting) return;

        near.value = true;
        stop();
        void Promise.allSettled([prefetch_pages(PHILOSOPHIES.map(({ href }) => href))]);
    },
    { rootMargin: ART_MARGIN },
);

function paint_glow(tint: string): string {
    return `radial-gradient(circle at 50% 32%, #fff 8%, ${tint} 34%)`;
}
</script>

<style scoped>
.philosophy-lead {
    margin-bottom: 72px;
}

.philosophy-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
}

.philosophy-card {
    display: flex;
    flex-direction: column;
    border-radius: 16px;
    border: 1px solid rgba(245, 245, 247, 0.06);
    background: rgba(255, 255, 255, 0.01);
    overflow: hidden;
    transition: background 0.25s ease, border-color 0.25s ease;
}

.philosophy-card:hover,
.philosophy-card:focus-visible {
    background: rgba(255, 255, 255, 0.025);
    border-color: rgba(245, 245, 247, 0.12);
}

.philosophy-art {
    position: relative;
    aspect-ratio: 4 / 5;
}

.near .philosophy-art {
    background: #f5f5f7;
    mask: var(--art) center / cover no-repeat;
}

.near .philosophy-art::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--paint);
    opacity: 0;
    transition: opacity 0.5s ease;
}

.philosophy-card:hover .philosophy-art::after,
.philosophy-card:focus-visible .philosophy-art::after {
    opacity: 1;
}

.philosophy-words {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 28px 28px;
}

.philosophy-name {
    font-size: 20px;
    font-weight: 600;
    color: #f5f5f7;
}

.philosophy-text {
    font-size: 14.5px;
    line-height: 1.65;
    color: var(--text-secondary);
}

@media (max-width: 900px) {
    .philosophy-words {
        padding: 0 20px 20px;
    }
}

@media (max-width: 640px) {
    .philosophy-grid {
        grid-template-columns: 1fr;
    }

    .philosophy-card {
        flex-direction: row;
        align-items: center;
    }

    .philosophy-art {
        flex: 0 0 38%;
    }

    .philosophy-words {
        padding: 24px 24px 24px 8px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .near .philosophy-art::after {
        transition: none;
    }
}
</style>
