import { assert } from '@/assert';

const KEY = 'm';
const PART = '[data-sound]';

export function is_sound_key(event: Event): boolean {
    assert(event.type.length > 0, 'the event type is empty');

    return 'key' in event && String(event.key).toLowerCase() === KEY;
}

export function is_sound_switch(event: Event): boolean {
    assert(event.type.length > 0, 'the event type is empty');

    if (is_sound_key(event)) return true;

    const { target } = event;

    return target instanceof Element ? target.closest(PART) !== null : false;
}
