import { afterAll, beforeAll, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { is_sound_key, is_sound_switch } from '../sound_switch';

class FakeElement extends EventTarget {
    private readonly inside: boolean;

    constructor(inside: boolean) {
        assert(typeof inside === 'boolean', 'the inside flag is not a boolean');

        super();
        this.inside = inside;
    }

    public closest(part: string): FakeElement | null {
        assert(part === '[data-sound]', 'the selector is not [data-sound]');

        return this.inside ? this : null;
    }
}

function create_event(name: string, sides: Readonly<Record<string, unknown>>): Event {
    assert(name.length > 0, 'the event name is empty');
    assert(!('type' in sides), 'the event properties contain a duplicate type');

    const event = new Event(name);

    for (const [side, value] of Object.entries(sides)) {
        Object.defineProperty(event, side, { value });
    }

    return event;
}

beforeAll(() => { vi.stubGlobal('Element', FakeElement); });
afterAll(() => { vi.unstubAllGlobals(); });

describe('the sound key', () => {
    test.each(['m', 'M'])('is %s for keydown and keyup events', (key) => {
        expect(is_sound_key(create_event('keydown', { key }))).toBe(true);
        expect(is_sound_key(create_event('keyup', { key }))).toBe(true);
        expect(is_sound_switch(create_event('keydown', { key }))).toBe(true);
    });

    test.each(['n', 'Escape', 'Meta', ' ', ''])('is not %p', (key) => {
        expect(is_sound_key(create_event('keydown', { key }))).toBe(false);
        expect(is_sound_switch(create_event('keydown', { key }))).toBe(false);
    });
});

describe('is_sound_switch', () => {
    test.each([
        ['on the switch', new FakeElement(true), true],
        ['beside the switch', new FakeElement(false), false],
        ['on a target that is not an element', new EventTarget(), false],
        ['without a target', null, false],
    ] as const)('returns true only for a press on the switch: %s', (_, target, wanted) => {
        expect(is_sound_switch(create_event('pointerup', { target }))).toBe(wanted);
        expect(is_sound_key(create_event('pointerup', { target }))).toBe(false);
    });
});
