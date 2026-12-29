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
    assert(surface !== undefined, 'the surface is undefined');
    assert(typeof leave === 'function', 'the leave callback is not a function');
    assert(typeof toggle_sound === 'function', 'the toggle_sound callback is not a function');

    useEventListener<KeyboardEvent>(surface, 'keydown', (event) => {
        if (MODIFIERS.some((name) => event[name])) return;
        if (event.key === 'Escape') leave();
        if (is_sound_key(event)) toggle_sound();
    });
}
