import { afterAll, beforeAll, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { is_sound_key, is_sound_switch } from '../sound_switch';

class FakeElement extends EventTarget {
    private readonly inside: boolean;

    constructor(inside: boolean) {
        assert(typeof inside === 'boolean', 'an element is part of the switch or it is not');

        super();
        this.inside = inside;
    }

    public closest(part: string): FakeElement | null {
        assert(part === '[data-sound]', 'only the switch is looked for');

        return this.inside ? this : null;
    }
}

function create_event(name: string, sides: Readonly<Record<string, unknown>>): Event {
    assert(name.length > 0, 'an event has a name');
    assert(!('type' in sides), 'an event has one name');

    const event = new Event(name);

    for (const [side, value] of Object.entries(sides)) {
        Object.defineProperty(event, side, { value });
    }

    return event;
}

beforeAll(() => { vi.stubGlobal('Element', FakeElement); });
afterAll(() => { vi.unstubAllGlobals(); });

describe('the key of the sound', () => {
    test.each(['m', 'M'])('is %s, on its way down and up', (key) => {
        expect(is_sound_key(create_event('keydown', { key }))).toBe(true);
        expect(is_sound_key(create_event('keyup', { key }))).toBe(true);
        expect(is_sound_switch(create_event('keydown', { key }))).toBe(true);
    });

    test.each(['n', 'Escape', 'Meta', ' ', ''])('is not %p', (key) => {
        expect(is_sound_key(create_event('keydown', { key }))).toBe(false);
        expect(is_sound_switch(create_event('keydown', { key }))).toBe(false);
    });
});

describe('a press on the switch', () => {
    test.each([
        ['on the switch', new FakeElement(true), true],
        ['beside the switch', new FakeElement(false), false],
        ['on the page itself', new EventTarget(), false],
        ['nowhere', null, false],
    ] as const)('%s', (_, target, wanted) => {
        expect(is_sound_switch(create_event('pointerup', { target }))).toBe(wanted);
        expect(is_sound_key(create_event('pointerup', { target }))).toBe(false);
    });
});
