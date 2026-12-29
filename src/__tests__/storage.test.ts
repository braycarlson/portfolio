import { afterAll, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { computed, ref } from 'vue';
import { visit } from '@/composables/__tests__/browser';
import { close_window, open_window } from '@/composables/__tests__/window';
import { at } from '@/philosophy/engine/vector';
import { use_sound } from '@/philosophy/tigerstyle/composables/use_sound';
import { PAGES } from '@/philosophy/tigerstyle/content';

function find_nothing(): boolean {
    return false;
}

function refuse(): never {
    throw new DOMException('Access is denied for this document.', 'SecurityError');
}

describe('a browser that refuses to store anything', () => {
    const read_storage = mock(refuse);
    const reports = spyOn(console, 'error').mockImplementation(find_nothing);

    beforeAll(() => { open_window(read_storage); });

    beforeEach(() => {
        read_storage.mockClear();
        reports.mockClear();
    });

    afterAll(() => {
        reports.mockRestore();
        close_window();
    });

    test('still shows TigerStyle, which starts without a sound', () => {
        const page = computed(() => at(PAGES, 0));
        const page_after = computed(() => null);
        const place = ref({ page: 0, step: 0 });

        const { leave, state } = visit(() => use_sound({
            has_picture: find_nothing,
            is_still: find_nothing,
            page,
            page_after,
            place,
            replay: find_nothing,
        }));

        expect(read_storage).toHaveBeenCalled();
        expect(reports).toHaveBeenCalledTimes(1);
        expect(state.on.value).toBe(false);
        leave();
    });
});
