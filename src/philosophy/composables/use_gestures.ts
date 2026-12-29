import type { MaybeRefOrGetter } from 'vue';
import { useEventListener } from '@vueuse/core';
import type { Pair } from '@/philosophy/engine/vector';
import { assert } from '@/assert';

const KEYS_BACK = Object.freeze(['ArrowLeft', 'ArrowUp', 'PageUp']);
const KEYS_ON = Object.freeze(['ArrowDown', 'ArrowRight', 'PageDown']);
const KEYS_PRESS = Object.freeze([' ', 'Enter']);
const MODIFIERS = Object.freeze(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const);
const SWIPE_MIN = 48;
const WHEEL_MIN = 8;
const WHEEL_QUIET_MS = 160;
const WHEEL_WAIT_LONG_MS = 1600;
const WHEEL_WAIT_MS = 500;

type Move = (stride: number) => void;

export type Surface = MaybeRefOrGetter<EventTarget | null>;

function is_zoomed(): boolean {
    return (window.visualViewport?.scale ?? 1) > 1.01;
}

function read_larger(across: number, along: number): number {
    assert(Number.isFinite(across), 'the horizontal distance is not finite');
    assert(Number.isFinite(along), 'the vertical distance is not finite');

    return Math.abs(across) > Math.abs(along) ? across : along;
}

export function use_keys(surface: Surface, move: Move): void {
    assert(surface !== undefined, 'the surface is undefined');
    assert(typeof move === 'function', 'the move callback is not a function');

    useEventListener<KeyboardEvent>(surface, 'keydown', (event) => {
        const back = KEYS_BACK.includes(event.key);

        if (!back) {
            if (!KEYS_ON.includes(event.key)) return;
        }

        if (MODIFIERS.some((name) => event[name])) return;

        event.preventDefault();
        move(back ? -1 : 1);
    });
}

export function use_press(
    surface: Surface,
    press: () => void,
    keys: readonly string[] = KEYS_PRESS,
): void {
    assert(surface !== undefined, 'the surface is undefined');
    assert(typeof press === 'function', 'the press callback is not a function');
    assert(keys.length > 0, 'the list of keys is empty');

    useEventListener<KeyboardEvent>(surface, 'keydown', (event) => {
        if (!keys.includes(event.key)) return;
        if (MODIFIERS.some((name) => event[name])) return;
        if (event.repeat) return;
        if (event.target !== document.body) return;

        event.preventDefault();
        press();
    });
}

export function use_swipe(surface: Surface, move: Move): void {
    assert(surface !== undefined, 'the surface is undefined');
    assert(typeof move === 'function', 'the move callback is not a function');

    let touched: Pair | null = null;

    useEventListener<TouchEvent>(surface, 'touchstart', ({ touches }) => {
        const finger = touches.length === 1 ? touches[0] : undefined;
        touched = finger ? [finger.clientX, finger.clientY] : null;
    }, { passive: true });

    useEventListener<TouchEvent>(surface, 'touchend', (event) => {
        const finger = event.changedTouches[0];

        if (!finger) return;
        if (!touched) return;
        if (is_zoomed()) return;

        const [across, along] = touched;
        const moved = read_larger(finger.clientX - across, finger.clientY - along);

        if (Math.abs(moved) > SWIPE_MIN) move(-Math.sign(moved));
    }, { passive: true });
}

export function use_wheel(surface: Surface, move: Move): void {
    assert(surface !== undefined, 'the surface is undefined');
    assert(typeof move === 'function', 'the move callback is not a function');

    let scrolled = 0;
    let wheeled = 0;

    useEventListener<WheelEvent>(surface, 'wheel', (event) => {
        const moved = read_larger(event.deltaX, event.deltaY);
        const quiet = event.timeStamp - wheeled > WHEEL_QUIET_MS;
        wheeled = event.timeStamp;

        if (event.ctrlKey) return;
        if (is_zoomed()) return;
        if (Math.abs(moved) < WHEEL_MIN) return;
        if (event.timeStamp - scrolled < (quiet ? WHEEL_WAIT_MS : WHEEL_WAIT_LONG_MS)) return;

        scrolled = event.timeStamp;
        move(Math.sign(moved));
    }, { passive: true });
}
