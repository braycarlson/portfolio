import { beforeEach, describe, expect, test, vi } from 'bun:test';
import { effectScope, nextTick, shallowRef } from 'vue';
import { assert } from '@/assert';
import {
    use_keys,
    use_press,
    use_swipe,
    use_wheel,
    type Surface,
} from '../use_gestures';

const MODIFIERS = Object.freeze(['altKey', 'ctrlKey', 'metaKey', 'shiftKey']);
const NOW_MS = 10_000;

const KEYS = Object.freeze([
    ['ArrowDown', 1],
    ['ArrowLeft', -1],
    ['ArrowRight', 1],
    ['ArrowUp', -1],
    ['PageDown', 1],
    ['PageUp', -1],
] as const);

const SWIPES = Object.freeze([
    ['left', [-90, 12], [1]],
    ['right', [90, -12], [-1]],
    ['up', [20, -80], [1]],
    ['down', [-20, 80], [-1]],
    ['hardly', [30, -40], []],
] as const);

type Gesture = (surface: Surface, move: (stride: number) => void) => void;
type Sides = Readonly<Record<string, unknown>>;

class Steps {
    public readonly strides: number[] = [];

    public take(stride: number): void {
        assert(Math.abs(stride) === 1, 'a move is one step');

        this.strides.push(stride);
    }
}

function follow(gesture: Gesture, surface: Surface): Steps {
    assert(typeof gesture === 'function', 'there is no gesture');
    assert(surface !== undefined, 'the gesture is made nowhere');

    const steps = new Steps();
    effectScope().run(() => { gesture(surface, steps.take.bind(steps)); });

    return steps;
}

function send(surface: EventTarget, name: string, sides: Sides): Event {
    assert(surface !== null, 'the event happens nowhere');
    assert(name.length > 0, 'an event has a name');
    assert(!('type' in sides), 'an event has one name');

    const event = new Event(name, { cancelable: true });

    for (const [side, value] of Object.entries(sides)) {
        Object.defineProperty(event, side, { value });
    }

    surface.dispatchEvent(event);

    return event;
}

function swipe(surface: EventTarget, across: number, along: number, fingers = 1): void {
    assert(surface !== null, 'the finger moves nowhere');
    assert(Number.isFinite(across), 'the finger moves sideways or it does not');
    assert(Number.isFinite(along), 'the finger moves up, down or neither');
    assert(fingers > 0, 'there is no finger');

    const touches = Array.from({ length: fingers }, () => ({ 'clientX': 200, 'clientY': 300 }));
    send(surface, 'touchstart', { touches });
    const lifted = [{ 'clientX': 200 + across, 'clientY': 300 + along }];
    send(surface, 'touchend', { 'changedTouches': lifted });
}

function zoom(scale: number): void {
    assert(scale > 0, 'the page has a size');

    vi.stubGlobal('window', { 'visualViewport': { scale } });
}

beforeEach(() => { zoom(1); });

describe('a key', () => {
    test.each(KEYS)('%s moves by %i and does nothing else', (key, stride) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);
        expect(send(surface, 'keydown', { key }).defaultPrevented).toBe(true);
        expect(strides).toEqual([stride]);
    });

    test.each(['a', 'End', 'Enter', 'Home', 'Tab', ' '])('%p is left to the browser', (key) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);
        expect(send(surface, 'keydown', { key }).defaultPrevented).toBe(false);
        expect(strides).toEqual([]);
    });

    test.each(MODIFIERS)('that is pressed with %s is left to the browser', (modifier) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);

        for (const [key] of KEYS) {
            const event = send(surface, 'keydown', { key, [modifier]: true });
            expect(event.defaultPrevented).toBe(false);
        }

        expect(strides).toEqual([]);
    });
});

describe('a press', () => {
    const body = new EventTarget();

    function listen(surface: Surface): () => number {
        assert(surface !== undefined, 'there is nothing to listen to');

        let count = 0;
        effectScope().run(() => { use_press(surface, () => { count += 1; }); });

        function read_count(): number {
            return count;
        }

        return read_count;
    }

    beforeEach(() => { vi.stubGlobal('document', { body }); });

    test.each([' ', 'Enter'])('of %p on the page goes on, once for every press', (key) => {
        const surface = new EventTarget();
        const read_count = listen(surface);
        expect(send(surface, 'keydown', { key, target: body }).defaultPrevented).toBe(true);
        expect(read_count()).toBe(1);

        const held = send(surface, 'keydown', { key, repeat: true, target: body });
        expect(held.defaultPrevented).toBe(false);
        expect(read_count()).toBe(1);
    });

    test.each([' ', 'Enter'])('of %p on a button belongs to the button', (key) => {
        const surface = new EventTarget();
        const read_count = listen(surface);
        const event = send(surface, 'keydown', { key, target: new EventTarget() });
        expect(event.defaultPrevented).toBe(false);
        expect(read_count()).toBe(0);
    });

    test('of another key, or with a modifier, is left to the browser', () => {
        const surface = new EventTarget();
        const read_count = listen(surface);

        const events = [
            ...['a', 'Escape', 'Tab'].map((key) => ({ key })),
            ...MODIFIERS.map((modifier) => ({ key: 'Enter', [modifier]: true })),
        ].map((sides) => send(surface, 'keydown', { ...sides, target: body }));

        expect(events.some((event) => event.defaultPrevented)).toBe(false);
        expect(read_count()).toBe(0);
    });

    test('of a key that something else listens to is left alone', () => {
        const surface = new EventTarget();
        const pressed: string[] = [];

        effectScope().run(() => {
            use_press(surface, () => { pressed.push('on'); }, ['Enter']);
            use_press(surface, () => { pressed.push('pause'); }, [' ']);
        });

        send(surface, 'keydown', { key: ' ', target: body });
        expect(pressed).toEqual(['pause']);
        send(surface, 'keydown', { key: 'Enter', target: body });
        expect(pressed).toEqual(['pause', 'on']);
    });

    test('does nothing while there is no surface', async () => {
        const surface = new EventTarget();
        const shown = shallowRef<EventTarget | null>(null);
        const read_count = listen(shown);
        send(surface, 'keydown', { key: 'Enter', target: body });
        expect(read_count()).toBe(0);

        shown.value = surface;
        await nextTick();
        send(surface, 'keydown', { key: 'Enter', target: body });
        expect(read_count()).toBe(1);
    });
});

describe('a swipe', () => {
    test.each(SWIPES)('%s is a step or none', (_, [across, along], wanted) => {
        const surface = new EventTarget();
        const { strides } = follow(use_swipe, surface);
        swipe(surface, across, along);
        expect(strides).toEqual([...wanted]);
    });

    test('with two fingers, or on a page that is zoomed in, is left to the browser', () => {
        const surface = new EventTarget();
        const { strides } = follow(use_swipe, surface);
        swipe(surface, -90, 0, 2);
        zoom(2);
        swipe(surface, -90, 0);
        expect(strides).toEqual([]);
    });
});

describe('a wheel', () => {
    test('moves one step for a whole flick, and another one after a rest', () => {
        const surface = new EventTarget();
        const { strides } = follow(use_wheel, surface);

        for (let turn = 0; turn < 70; turn += 1) {
            const turned = { 'deltaX': 0, 'deltaY': 120 * 0.95 ** turn };
            send(surface, 'wheel', { ...turned, 'timeStamp': NOW_MS + turn * 16 });
        }

        expect(strides).toEqual([1]);
        send(surface, 'wheel', { 'deltaX': 0, 'deltaY': -120, 'timeStamp': NOW_MS + 2000 });
        expect(strides).toEqual([1, -1]);
    });

    test('that zooms, or that turns on a page that is zoomed in, is left to the browser', () => {
        const surface = new EventTarget();
        const { strides } = follow(use_wheel, surface);
        const turned = { 'deltaX': 0, 'deltaY': 120 };
        send(surface, 'wheel', { ...turned, 'ctrlKey': true, 'timeStamp': NOW_MS });
        zoom(1.5);
        send(surface, 'wheel', { ...turned, 'timeStamp': NOW_MS + 5000 });
        expect(strides).toEqual([]);
    });
});

describe('a page without a surface', () => {
    test('keeps every gesture for the browser until the surface is back', async () => {
        const surface = new EventTarget();
        const shown = shallowRef<EventTarget | null>(null);

        const all = [use_keys, use_swipe, use_wheel].map((gesture) => follow(gesture, shown));

        function make_all(): Event {
            swipe(surface, -90, 0);
            send(surface, 'wheel', { 'deltaX': 0, 'deltaY': 120, 'timeStamp': NOW_MS });

            return send(surface, 'keydown', { key: 'PageDown' });
        }

        expect(make_all().defaultPrevented).toBe(false);
        expect(all.map(({ strides }) => strides)).toEqual([[], [], []]);

        shown.value = surface;
        await nextTick();
        expect(make_all().defaultPrevented).toBe(true);
        expect(all.map(({ strides }) => strides)).toEqual([[1], [1], [1]]);

        shown.value = null;
        await nextTick();
        expect(make_all().defaultPrevented).toBe(false);
        expect(all.map(({ strides }) => strides)).toEqual([[1], [1], [1]]);
    });
});
