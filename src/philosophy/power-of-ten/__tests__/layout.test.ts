import { afterEach, describe, expect, test, vi } from 'bun:test';
import { shallowRef, type Ref } from 'vue';
import { close_browser, visit } from '@/composables/__tests__/browser';
import { use_layout } from '../composables/use_layout';

function create_part(): Ref<HTMLElement> {
    const part = { children: [{}], 'getBoundingClientRect': find_box };

    return shallowRef(part as unknown as HTMLElement);
}

function create_range(): object {
    return { 'getBoundingClientRect': find_box, 'selectNodeContents': select };
}

function find_box(): Partial<DOMRect> {
    return { bottom: 0, left: 0, right: 0, top: 0 };
}

function select(): void {
    return undefined;
}

describe('use_layout', () => {
    afterEach(close_browser);

    test('returns a positive page size in a window without a size', () => {
        vi.stubGlobal('document', { 'createRange': create_range });
        vi.stubGlobal('innerHeight', 0);
        vi.stubGlobal('innerWidth', 0);

        const { leave, state } = visit(() => use_layout({
            bar: create_part(),
            controls: create_part(),
            header: create_part(),
            script: create_part(),
        }));

        const { height, width } = state();
        leave();

        expect(Math.min(height, width)).toBeGreaterThan(0);
    });
});
