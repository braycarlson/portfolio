import { describe, expect, spyOn, test } from 'bun:test';
import { effectScope, shallowRef } from 'vue';
import { assert } from '@/assert';
import { use_scroll_container } from '../use_scroll_container';

const GESTURES = Object.freeze(['keydown', 'touchend', 'touchstart', 'wheel']);

function create_element(tall: number): HTMLElement {
    assert(tall > 0, 'the scroll height is not positive');

    const sizes = { 'clientHeight': 200, 'scrollHeight': tall };

    return Object.assign(new EventTarget(), sizes) as unknown as HTMLElement;
}

function is_held(tall: number, name: string, key = ''): boolean {
    assert(tall > 0, 'the scroll height is not positive');
    assert(name.length > 0, 'the event name is empty');
    assert(typeof key === 'string', 'the key is not a string');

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

describe('use_scroll_container', () => {
    test.each(GESTURES)('stops the propagation of %s only if the content overflows', (name) => {
        expect(is_held(201.4, name)).toBe(true);
        expect(is_held(201, name)).toBe(false);
        expect(is_held(200, name)).toBe(false);
    });

    test('does not stop the propagation of the left and right arrow keys', () => {
        const keys = ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'PageDown', 'PageUp'];
        const held = keys.filter((key) => is_held(400, 'keydown', key));
        expect(held).toEqual(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp']);
    });
});
