import { describe, expect, spyOn, test } from 'bun:test';
import { effectScope, shallowRef } from 'vue';
import { assert } from '@/assert';
import { use_scroll_container } from '../use_scroll_container';

const GESTURES = Object.freeze(['keydown', 'touchend', 'touchstart', 'wheel']);

function create_element(tall: number): HTMLElement {
    assert(tall > 0, 'the element is empty');

    const sizes = { 'clientHeight': 200, 'scrollHeight': tall };

    return Object.assign(new EventTarget(), sizes) as unknown as HTMLElement;
}

function is_held(tall: number, name: string, key = ''): boolean {
    assert(tall > 0, 'the element is empty');
    assert(name.length > 0, 'an event has a name');
    assert(typeof key === 'string', 'a key has a name');

    const element = create_element(tall);
    const container = shallowRef(element);
    effectScope().run(() => { use_scroll_container(container); });

    const event = new Event(name, { cancelable: true });

    if (key) Object.defineProperty(event, 'key', { value: key });

    const stopped = spyOn(event, 'stopPropagation');
    element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);

    return stopped.mock.calls.length > 0;
}

describe('words that are longer than their window', () => {
    test.each(GESTURES)('keep every %s for themselves', (name) => {
        expect(is_held(201.4, name)).toBe(true);
        expect(is_held(201, name)).toBe(false);
        expect(is_held(200, name)).toBe(false);
    });

    test('leave the keys that move sideways to the page', () => {
        const keys = ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'PageDown', 'PageUp'];
        const held = keys.filter((key) => is_held(400, 'keydown', key));
        expect(held).toEqual(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp']);
    });
});
