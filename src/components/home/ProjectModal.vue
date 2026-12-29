<template>
    <BaseModal :open="!!repo" transition="modal" @close="$emit('close')">
        <button
            class="modal-nav modal-nav-prev"
            :disabled="!has_prev"
            @click="$emit('prev')"
        >
            <IconArrowLeft />
        </button>

        <div v-if="repo" class="modal-card">
            <button class="modal-close" @click="$emit('close')">&times;</button>

            <div class="modal-header">
                <div class="modal-tags">
                    <div class="modal-lang" :style="{ color: lang_color(repo.language) }">
                        <span class="modal-lang-dot" :style="{ background: lang_color(repo.language) }" />
                        {{ repo.language || 'Unknown' }}
                    </div>
                    <span v-if="repo.archived" class="modal-archived">
                        Archived
                    </span>
                </div>
                <h2 class="modal-name">{{ repo.name }}</h2>
                <p class="modal-desc">{{ repo.description || 'No description provided.' }}</p>
            </div>

            <div class="modal-stats-row">
                <div class="modal-stat-block">
                    <span class="modal-stat-num">{{ repo.stargazers_count }}</span>
                    <span class="modal-stat-label">Stars</span>
                </div>
                <div class="modal-stat-block">
                    <span class="modal-stat-num">{{ repo.forks_count }}</span>
                    <span class="modal-stat-label">Forks</span>
                </div>
                <div class="modal-stat-block">
                    <span class="modal-stat-num">{{ repo.open_issues_count }}</span>
                    <span class="modal-stat-label">Issues</span>
                </div>
                <div class="modal-stat-block">
                    <span class="modal-stat-num">{{ format_size(repo.size) }}</span>
                    <span class="modal-stat-label">Size</span>
                </div>
            </div>

            <div class="modal-story">
                <p class="modal-story-text">{{ story || 'No description provided.' }}</p>
            </div>

            <div class="modal-footer-meta">
                <div class="modal-footer-cell">
                    <span class="modal-footer-label">License</span>
                    <span class="modal-footer-value">{{ repo.license?.spdx_id || 'None' }}</span>
                </div>
                <div class="modal-footer-cell modal-footer-cell-border">
                    <span class="modal-footer-label">Created</span>
                    <span class="modal-footer-value">{{ format_date(repo.created_at) }}</span>
                </div>
                <div class="modal-footer-cell modal-footer-cell-border">
                    <span class="modal-footer-label">Updated</span>
                    <span class="modal-footer-value">{{ format_date(repo.updated_at) }}</span>
                </div>
            </div>

            <a
                :href="repo.html_url"
                target="_blank"
                rel="noopener"
                class="modal-github-btn"
            >
                <IconGithub />
                View on GitHub
            </a>
        </div>

        <button
            class="modal-nav modal-nav-next"
            :disabled="!has_next"
            @click="$emit('next')"
        >
            <IconArrowRight />
        </button>
    </BaseModal>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useEventListener } from '@vueuse/core';
import type { Repo } from '@/types/github';
import { assert } from '@/assert';
import BaseModal from '@/components/shared/BaseModal.vue';
import IconArrowLeft from '@/components/shared/icons/IconArrowLeft.vue';
import IconArrowRight from '@/components/shared/icons/IconArrowRight.vue';
import IconGithub from '@/components/shared/icons/IconGithub.vue';
import { lang_color } from '@/data/languages';
import { PROJECT_META } from '@/data/project';

const props = defineProps<{
    has_prev: boolean;
    has_next: boolean;
    repo: Repo | null;
}>();

const emit = defineEmits<{
    close: [];
    prev: [];
    next: [];
}>();

const story = computed(() => {
    if (!props.repo) return null;
    return PROJECT_META[props.repo.name]?.story || null;
});

function format_date(iso: string): string {
    assert(iso.length > 0, 'format_date received an empty string');

    const date = new Date(iso);
    assert(!isNaN(date.getTime()), `format_date received an invalid ISO string: ${iso}`);

    return date.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
    });
}

function format_size(kilobytes: number): string {
    assert(kilobytes >= 0, `format_size received a negative value: ${kilobytes}`);

    if (kilobytes < 1024) return kilobytes + ' KB';
    return (kilobytes / 1024).toFixed(1) + ' MB';
}

useEventListener('keydown', (event: KeyboardEvent) => {
    if (!props.repo) return;

    if (event.key === 'ArrowLeft') {
        if (props.has_prev) emit('prev');
    }

    if (event.key === 'ArrowRight') {
        if (props.has_next) emit('next');
    }
});
</script>

<style scoped>
.modal-card,
.modal-nav {
    --scale: clamp(50px, min(100vw / 7.8, (100vh - 240px) / 6.6), 120px);
}

.modal-nav {
    width: max(40px, 0.48 * var(--scale));
    height: max(40px, 0.48 * var(--scale));
    border-radius: 50%;
    border: 1px solid rgba(245, 245, 247, 0.12);
    background: #0d0d12;
    color: rgba(245, 245, 247, 0.6);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: max(14px, 0.16 * var(--scale));
    transition: all 0.2s ease;
}

.modal-nav:hover:not(:disabled) {
    border-color: rgba(245, 245, 247, 0.25);
    color: #f5f5f7;
}

.modal-nav:disabled {
    opacity: 0.15;
    cursor: default;
}

.modal-card {
    position: relative;
    display: flex;
    flex-direction: column;
    width: min(100%, max(540px, 5.8 * var(--scale)));
    max-height: 100%;
    margin: auto 0;
    border-radius: max(20px, 0.24 * var(--scale));
    background: #0d0d12;
    border: 1px solid rgba(245, 245, 247, 0.12);
    padding: calc(0.44 * var(--scale));
    cursor: default;
    touch-action: none;
}

.modal-card > * {
    flex-shrink: 0;
}

.modal-close {
    position: absolute;
    top: calc(0.2 * var(--scale));
    right: calc(0.2 * var(--scale));
    width: max(32px, 0.36 * var(--scale));
    height: max(32px, 0.36 * var(--scale));
    border-radius: 10px;
    border: none;
    background: transparent;
    color: rgba(245, 245, 247, 0.28);
    font-size: max(20px, 0.22 * var(--scale));
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: color 0.3s ease;
}

.modal-close:hover {
    color: #f5f5f7;
}

.modal-header {
    margin-bottom: calc(0.28 * var(--scale));
}

.modal-tags {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: calc(0.16 * var(--scale));
}

.modal-lang {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: max(13px, 0.13 * var(--scale));
    font-weight: 600;
}

.modal-archived {
    display: flex;
    align-items: center;
    margin: -2px 0;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(245, 245, 247, 0.12);
    font-size: max(11px, 0.11 * var(--scale));
    font-weight: 500;
    letter-spacing: 0.02em;
    color: var(--text-tertiary);
}

.modal-lang-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
}

.modal-name {
    font-size: max(24px, 0.34 * var(--scale));
    font-weight: 600;
    letter-spacing: -0.03em;
    color: #f5f5f7;
    margin: 0 0 calc(0.12 * var(--scale));
}

.modal-desc {
    font-size: max(14px, 0.16 * var(--scale));
    font-weight: 400;
    line-height: 1.7;
    color: var(--text-secondary);
    margin: 0;
    height: 3.4em;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.modal-stats-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: max(6px, 0.08 * var(--scale));
    margin-bottom: calc(0.28 * var(--scale));
}

.modal-stat-block {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: max(54px, 0.64 * var(--scale));
    border-radius: max(10px, 0.14 * var(--scale));
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(245, 245, 247, 0.06);
}

.modal-stat-num {
    font-family: "Inter", sans-serif;
    font-size: max(min(3.2vw, 16px), 0.2 * var(--scale));
    font-weight: 600;
    line-height: 1.2;
    color: #f5f5f7;
}

.modal-stat-label {
    font-size: max(11px, 0.11 * var(--scale));
    font-weight: 500;
    line-height: 1.2;
    color: var(--text-tertiary);
}

.modal-story {
    display: flex;
    flex-shrink: 1;
    min-height: 0;
    height: calc(12em + 0.48 * var(--scale) + 2px);
    padding: calc(0.24 * var(--scale)) calc(0.28 * var(--scale));
    font-size: max(clamp(13px, 3.6vw, 14px), 0.15 * var(--scale));
    border-radius: max(12px, 0.16 * var(--scale));
    margin-bottom: calc(0.28 * var(--scale));
    background: rgba(255, 255, 255, 0.015);
    border: 1px solid rgba(245, 245, 247, 0.06);
}

.modal-story-text {
    flex: 1;
    font-weight: 400;
    line-height: 1.8;
    color: var(--text-secondary);
    margin: 0;
    padding-right: calc(0.12 * var(--scale));
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.06) transparent;
    overscroll-behavior: contain;
    touch-action: pan-y;
}

.modal-footer-meta {
    display: flex;
    gap: 0;
    margin-bottom: calc(0.28 * var(--scale));
    border-radius: max(12px, 0.14 * var(--scale));
    overflow: hidden;
    border: 1px solid rgba(245, 245, 247, 0.06);
}

.modal-footer-cell {
    flex: 1;
    height: max(46px, 0.48 * var(--scale));
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: rgba(255, 255, 255, 0.02);
}

.modal-footer-cell-border {
    border-left: 1px solid rgba(245, 245, 247, 0.04);
}

.modal-footer-label {
    font-size: max(11px, 0.11 * var(--scale));
    font-weight: 500;
    line-height: 1.2;
    color: var(--text-tertiary);
}

.modal-footer-value {
    font-size: max(12px, 0.14 * var(--scale));
    font-weight: 600;
    line-height: 1.2;
    color: var(--text-secondary);
}

.modal-github-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    padding: max(12px, 0.15 * var(--scale)) 0;
    border-radius: max(12px, 0.14 * var(--scale));
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(245, 245, 247, 0.12);
    color: #f5f5f7;
    font-size: max(14px, 0.15 * var(--scale));
    font-weight: 600;
    text-decoration: none;
    transition: background 0.25s ease, border-color 0.25s ease;
}

.modal-github-btn .icon {
    font-size: 1em;
}

.modal-github-btn:hover {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(245, 245, 247, 0.2);
}

@media (max-width: 700px) {
    .modal-story {
        height: calc(14.4em + 0.48 * var(--scale) + 2px);
    }
}

@media (max-width: 600px) {
    .modal-desc {
        height: auto;
        -webkit-line-clamp: 4;
    }

    .modal-story {
        height: auto;
    }

    .modal-story-text {
        line-height: 1.6;
    }

    .modal-close {
        top: 12px;
        right: 12px;
        width: 44px;
        height: 44px;
        font-size: 24px;
        border-radius: 12px;
    }

    .modal-nav {
        display: none;
    }
}

@media (max-height: 590px), (max-width: 700px) and (max-height: 690px) {
    .modal-card {
        max-height: none;
        touch-action: pan-y;
    }

    .modal-story-text {
        overflow-y: visible;
    }
}
</style>
