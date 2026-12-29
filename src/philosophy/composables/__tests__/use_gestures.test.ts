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
    ['too short', [30, -40], []],
] as const);

type Gesture = (surface: Surface, move: (stride: number) => void) => void;
type Sides = Readonly<Record<string, unknown>>;

class Steps {
    public readonly strides: number[] = [];

    public take(stride: number): void {
        assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');

        this.strides.push(stride);
    }
}

function follow(gesture: Gesture, surface: Surface): Steps {
    assert(typeof gesture === 'function', 'the gesture is not a function');
    assert(surface !== undefined, 'the surface is undefined');

    const steps = new Steps();
    effectScope().run(() => { gesture(surface, steps.take.bind(steps)); });

    return steps;
}

function send(surface: EventTarget, name: string, sides: Sides): Event {
    assert(surface !== null, 'the surface is null');
    assert(name.length > 0, 'the event name is empty');
    assert(!('type' in sides), 'the event properties contain a duplicate type');

    const event = new Event(name, { cancelable: true });

    for (const [side, value] of Object.entries(sides)) {
        Object.defineProperty(event, side, { value });
    }

    surface.dispatchEvent(event);

    return event;
}

function swipe(surface: EventTarget, across: number, along: number, fingers = 1): void {
    assert(surface !== null, 'the surface is null');
    assert(Number.isFinite(across), 'the horizontal distance is not finite');
    assert(Number.isFinite(along), 'the vertical distance is not finite');
    assert(fingers > 0, 'the number of fingers is not positive');

    const touches = Array.from({ length: fingers }, () => ({ 'clientX': 200, 'clientY': 300 }));
    send(surface, 'touchstart', { touches });
    const lifted = [{ 'clientX': 200 + across, 'clientY': 300 + along }];
    send(surface, 'touchend', { 'changedTouches': lifted });
}

function zoom(scale: number): void {
    assert(scale > 0, 'the scale of the visual viewport is not positive');

    vi.stubGlobal('window', { 'visualViewport': { scale } });
}

beforeEach(() => { zoom(1); });

describe('use_keys', () => {
    test.each(KEYS)('%s moves by %i and prevents the default action', (key, stride) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);
        expect(send(surface, 'keydown', { key }).defaultPrevented).toBe(true);
        expect(strides).toEqual([stride]);
    });

    test.each(['a', 'End', 'Enter', 'Home', 'Tab', ' '])('%p is ignored', (key) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);
        expect(send(surface, 'keydown', { key }).defaultPrevented).toBe(false);
        expect(strides).toEqual([]);
    });

    test.each(MODIFIERS)('a key with the modifier %s is ignored', (modifier) => {
        const surface = new EventTarget();
        const { strides } = follow(use_keys, surface);

        for (const [key] of KEYS) {
            const event = send(surface, 'keydown', { key, [modifier]: true });
            expect(event.defaultPrevented).toBe(false);
        }

        expect(strides).toEqual([]);
    });
});

describe('use_press', () => {
    const body = new EventTarget();

    function listen(surface: Surface): () => number {
        assert(surface !== undefined, 'the surface is undefined');

        let count = 0;
        effectScope().run(() => { use_press(surface, () => { count += 1; }); });

        function read_count(): number {
            return count;
        }

        return read_count;
    }

    beforeEach(() => { vi.stubGlobal('document', { body }); });

    test.each([' ', 'Enter'])('%p on the page calls the callback once per key press', (key) => {
        const surface = new EventTarget();
        const read_count = listen(surface);
        expect(send(surface, 'keydown', { key, target: body }).defaultPrevented).toBe(true);
        expect(read_count()).toBe(1);

        const held = send(surface, 'keydown', { key, repeat: true, target: body });
        expect(held.defaultPrevented).toBe(false);
        expect(read_count()).toBe(1);
    });

    test.each([' ', 'Enter'])('%p on a button does not call the callback', (key) => {
        const surface = new EventTarget();
        const read_count = listen(surface);
        const event = send(surface, 'keydown', { key, target: new EventTarget() });
        expect(event.defaultPrevented).toBe(false);
        expect(read_count()).toBe(0);
    });

    test('other keys and keys with a modifier are ignored', () => {
        const surface = new EventTarget();
        const read_count = listen(surface);

        const events = [
            ...['a', 'Escape', 'Tab'].map((key) => ({ key })),
            ...MODIFIERS.map((modifier) => ({ key: 'Enter', [modifier]: true })),
        ].map((sides) => send(surface, 'keydown', { ...sides, target: body }));

        expect(events.some((event) => event.defaultPrevented)).toBe(false);
        expect(read_count()).toBe(0);
    });

    test('a key calls only the callback that is registered for it', () => {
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

    test('ignores key presses while the surface is null', async () => {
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

describe('use_swipe', () => {
    test.each(SWIPES)('moves 1 step only for a long swipe: %s', (_, [across, along], wanted) => {
        const surface = new EventTarget();
        const { strides } = follow(use_swipe, surface);
        swipe(surface, across, along);
        expect(strides).toEqual([...wanted]);
    });

    test('ignores a swipe with 2 fingers and a swipe on a zoomed page', () => {
        const surface = new EventTarget();
        const { strides } = follow(use_swipe, surface);
        swipe(surface, -90, 0, 2);
        zoom(2);
        swipe(surface, -90, 0);
        expect(strides).toEqual([]);
    });
});

describe('use_wheel', () => {
    test('a flick moves 1 step and a flick after a pause moves 1 more step', () => {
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

    test('ignores a wheel event with ctrlKey and a wheel event on a zoomed page', () => {
        const surface = new EventTarget();
        const { strides } = follow(use_wheel, surface);
        const turned = { 'deltaX': 0, 'deltaY': 120 };
        send(surface, 'wheel', { ...turned, 'ctrlKey': true, 'timeStamp': NOW_MS });
        zoom(1.5);
        send(surface, 'wheel', { ...turned, 'timeStamp': NOW_MS + 5000 });
        expect(strides).toEqual([]);
    });
});

describe('the gestures without a surface', () => {
    test('are ignored until the surface is set and after it is removed', async () => {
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
