import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    mock,
    spyOn,
    test,
    vi,
    type Mock,
} from 'bun:test';
import { computed, nextTick, ref, type Ref } from 'vue';
import { assert } from '@/assert';
import { FakeStorage, visit } from '@/composables/__tests__/browser';
import { close_window, open_window } from '@/composables/__tests__/window';
import { at } from '@/philosophy/engine/vector';
import { use_sound as use_rule_sound } from '../power-of-ten/composables/use_sound';
import { PAGES as RULES } from '../power-of-ten/content';
import { Speaker as RuleSpeaker } from '../sound/speaker';
import { use_sound as use_test_sound } from '../testing/composables/use_sound';
import { PAGES as TESTS } from '../testing/content';
import { Speaker as TestSpeaker } from '../testing/sound/speaker';
import { use_sound as use_principle_sound } from '../tigerstyle/composables/use_sound';
import { PAGES as PRINCIPLES } from '../tigerstyle/content';
import { Speaker as PrincipleSpeaker } from '../tigerstyle/sound/speaker';

const KEY = 'stories-sound';

class FakeElement extends EventTarget {
    public closest(): null {
        return null;
    }
}

interface Booth {
    readonly on: Ref<boolean>;
    readonly toggle: () => void;
    readonly wanted: Ref<boolean>;
}

interface Story {
    readonly is_on: () => boolean;
    readonly leave: () => void;
    readonly start: Mock<() => unknown>;
    readonly toggle: () => void;
}

function find_nothing(): boolean {
    return false;
}

function has_picture(): boolean {
    return true;
}

function open_power_of_ten(): Story {
    const start = spyOn(RuleSpeaker.prototype, 'start').mockImplementation(find_nothing);

    const { leave, state } = visit(() => use_rule_sound({
        frozen: ref(false),
        page: ref(at(RULES, 1)),
        place: ref({ page: 1, step: 0 }),
        waiting: ref(false),
    }));

    function is_on(): boolean {
        return state.audible.value;
    }

    return { is_on, leave, start, toggle: state.toggle_sound };
}

function open_testing(): Story {
    const start = spyOn(TestSpeaker.prototype, 'start').mockImplementation(turn_on);

    const { leave, state } = visit(() => use_test_sound({
        has_picture,
        page: computed(() => at(TESTS, 1)),
        page_after: computed(() => null),
        place: ref({ page: 1, step: 0 }),
    }));

    return { ...read_switch(state), leave, start };
}

function open_tigerstyle(): Story {
    const start = spyOn(PrincipleSpeaker.prototype, 'start').mockImplementation(turn_on);

    const { leave, state } = visit(() => use_principle_sound({
        has_picture,
        is_still: find_nothing,
        page: computed(() => at(PRINCIPLES, 1)),
        page_after: computed(() => null),
        place: ref({ page: 1, step: 0 }),
        replay: find_nothing,
    }));

    return { ...read_switch(state), leave, start };
}

function press(name: string, key: string): void {
    assert(name.length > 0, 'the event name is empty');
    assert(key.length > 0, 'the key name is empty');

    const event = new Event(name);
    Object.defineProperty(event, 'key', { value: key });
    window.dispatchEvent(event);
}

function read_switch(speaker: Booth): Pick<Story, 'is_on' | 'toggle'> {
    assert(!speaker.on.value, 'the sound is already on');

    function is_on(): boolean {
        return speaker.on.value;
    }

    function toggle(): void {
        speaker.toggle();
    }

    return { is_on, toggle };
}

function turn_on(this: Booth): Promise<void> {
    this.on.value = true;
    this.wanted.value = true;

    return Promise.resolve();
}

const STORIES = Object.freeze([
    ['The Power of Ten', open_power_of_ten, 'keyup'],
    ['The Hunt', open_testing, 'keydown'],
    ['TigerStyle', open_tigerstyle, 'keydown'],
] as const);

beforeAll(() => {
    const storage = new FakeStorage();
    vi.stubGlobal('Element', FakeElement);
    open_window(() => storage);
});

afterEach(() => {
    mock.restore();
    window.localStorage.removeItem(KEY);
});

afterAll(close_window);

describe.each(STORIES)('the sound of %s', (_, open, name) => {
    test('is off by default and does not store the default value', async () => {
        const { is_on, leave } = open();
        press(name, 'ArrowRight');
        await nextTick();

        expect(is_on()).toBe(false);
        expect(window.localStorage.getItem(KEY)).toBeNull();
        leave();
    });

    test('toggle switches the sound on and off and stores the setting', async () => {
        const { is_on, leave, toggle } = open();
        toggle();
        await nextTick();
        expect(is_on()).toBe(true);
        expect(window.localStorage.getItem(KEY)).toBe('true');

        toggle();
        await nextTick();
        expect(is_on()).toBe(false);
        expect(window.localStorage.getItem(KEY)).toBe('false');
        leave();
    });

    test('starts at the first key event if the stored setting is true', async () => {
        window.localStorage.setItem(KEY, 'true');
        const { is_on, leave, start } = open();
        expect(is_on()).toBe(false);

        press(name, 'ArrowRight');
        expect(is_on()).toBe(true);
        expect(start).toHaveBeenCalledTimes(1);
        leave();
    });

    test('the M key turns the sound on once and does not turn it off again', async () => {
        window.localStorage.setItem(KEY, 'true');
        const { is_on, leave, start, toggle } = open();

        press('keydown', 'm');
        expect(start).not.toHaveBeenCalled();
        toggle();
        press('keyup', 'm');
        await nextTick();

        expect(is_on()).toBe(true);
        expect(start).toHaveBeenCalledTimes(1);
        expect(window.localStorage.getItem(KEY)).toBe('true');
        leave();
    });
});
