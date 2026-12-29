import { useEventListener } from '@vueuse/core';
import { assert } from '@/assert';
import { is_sound_key } from '../sound_switch';
import type { Surface } from './use_gestures';

const MODIFIERS = Object.freeze(['altKey', 'ctrlKey', 'metaKey', 'repeat'] as const);

export interface Shortcuts {
    readonly leave: () => void;
    readonly toggle_sound: () => void;
}

export function use_shortcuts(surface: Surface, { leave, toggle_sound }: Shortcuts): void {
    assert(surface !== undefined, 'a key is pressed somewhere');
    assert(typeof leave === 'function', 'a story can be closed');
    assert(typeof toggle_sound === 'function', 'the sound has a switch');

    useEventListener<KeyboardEvent>(surface, 'keydown', (event) => {
        if (MODIFIERS.some((name) => event[name])) return;
        if (event.key === 'Escape') leave();
        if (is_sound_key(event)) toggle_sound();
    });
}
