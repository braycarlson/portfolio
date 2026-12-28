import { afterAll, beforeAll, beforeEach, describe, expect, mock, spyOn, test, vi } from 'bun:test';
import { computed, ref } from 'vue';
import { assert } from '@/assert';
import { FakeTab, visit } from '@/composables/__tests__/browser';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '@/philosophy/tigerstyle/content';

function create_window(read_storage: () => Storage): EventTarget {
    assert(typeof read_storage === 'function', 'the storage is read or refused');

    return Object.defineProperties(new EventTarget(), {
        'cancelAnimationFrame': { value: find_nothing },
        'localStorage': { get: read_storage },
        'requestAnimationFrame': { value: find_nothing },
    });
}

function find_nothing(): boolean {
    return false;
}

function refuse(): never {
    throw new DOMException('Access is denied for this document.', 'SecurityError');
}

describe('a browser that refuses to store anything', () => {
    const read_storage = mock(refuse);
    const reports = spyOn(console, 'error').mockImplementation(find_nothing);

    beforeAll(() => {
        vi.stubGlobal('document', new FakeTab());
        vi.stubGlobal('window', create_window(read_storage));
    });

    beforeEach(() => {
        read_storage.mockClear();
        reports.mockClear();
    });

    afterAll(() => {
        reports.mockRestore();
        vi.unstubAllGlobals();
    });

    test('still shows TigerStyle, which starts without a sound', async () => {
        const { use_sound } = await import('@/philosophy/tigerstyle/composables/use_sound');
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
