import { defaultWindow, setSSRHandler, type StorageLike } from '@vueuse/core';
import { vi } from 'bun:test';
import { assert } from '@/assert';
import { FakeTab } from './browser';

function find_nothing(): boolean {
    return false;
}

function read_default(): Storage | undefined {
    return defaultWindow?.localStorage;
}

export function close_window(): void {
    setSSRHandler('getDefaultStorage', read_default);
    vi.unstubAllGlobals();
}

export function open_window(read_storage: () => StorageLike): void {
    assert(typeof read_storage === 'function', 'the read_storage callback is not a function');

    const opened = Object.defineProperties(new EventTarget(), {
        'cancelAnimationFrame': { value: find_nothing },
        'localStorage': { get: read_storage },
        'requestAnimationFrame': { value: find_nothing },
    });

    setSSRHandler('getDefaultStorage', read_storage);
    vi.stubGlobal('document', new FakeTab());
    vi.stubGlobal('window', opened);
}
