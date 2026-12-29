import { describe, expect, test } from 'bun:test';
import { effectScope } from 'vue';
import { assert } from '@/assert';
import { use_shortcuts } from '../use_shortcuts';

const MODIFIERS = Object.freeze(['altKey', 'ctrlKey', 'metaKey', 'repeat']);

function listen(): { readonly calls: string[]; readonly surface: EventTarget } {
    const calls: string[] = [];
    const surface = new EventTarget();

    function leave(): void {
        calls.push('leave');
    }

    function toggle_sound(): void {
        calls.push('toggle_sound');
    }

    effectScope().run(() => { use_shortcuts(surface, { leave, toggle_sound }); });

    return { calls, surface };
}

function press(surface: EventTarget, sides: Readonly<Record<string, unknown>>): Event {
    assert(surface !== null, 'the key is pressed nowhere');
    assert('key' in sides, 'a key has a name');

    const event = new Event('keydown', { cancelable: true });

    for (const [side, value] of Object.entries(sides)) {
        Object.defineProperty(event, side, { value });
    }

    surface.dispatchEvent(event);

    return event;
}

describe('the keys of a story', () => {
    test.each([
        ['Escape', 'leave'],
        ['m', 'toggle_sound'],
        ['M', 'toggle_sound'],
    ])('%s does one thing, once', (key, wanted) => {
        const { calls, surface } = listen();
        press(surface, { key });

        expect(calls).toEqual([wanted]);
    });

    test('every other key is left to the page', () => {
        const { calls, surface } = listen();

        for (const key of ['Enter', ' ', 'ArrowRight', 'Tab', 'n', 'Esc', 'F5']) {
            expect(press(surface, { key }).defaultPrevented).toBe(false);
        }

        expect(calls).toEqual([]);
    });

    test.each(MODIFIERS)('a key with %s is left to the browser', (modifier) => {
        const { calls, surface } = listen();

        for (const key of ['Escape', 'm']) press(surface, { key, [modifier]: true });

        expect(calls).toEqual([]);
    });
});
