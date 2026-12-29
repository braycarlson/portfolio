import { afterEach, beforeEach, describe, expect, mock, spyOn, test, vi } from 'bun:test';
import { ref } from 'vue';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { find_family } from '../../sound/clips';
import { Sound } from '../../sound/sound';
import { Speaker } from '../../sound/speaker';
import { FakeContext, read_loud } from './device';
import { open_files } from './files';
import { find_scene, list_moments } from './listen';

const FIRST = 'snapshots';
const LOST = 'The sound didn’t load.';
const RATE = 60;
const RESTS = 1200;
const SECOND = 'properties';
const TOUCHES: readonly string[] = Object.freeze(['blow', 'part', 'shut', 'strike', 'tap']);
const TURNS = 80;

interface Booth {
    readonly contexts: FakeContext[];
    readonly missing: Set<string>;
    readonly pages: string[];
    readonly speaker: Speaker;
}

function create_booth(): Booth {
    const contexts: FakeContext[] = [];
    const missing = new Set<string>();
    const pages = [FIRST, SECOND];

    open_files(missing);

    function create_context(): AudioContext {
        const context = new FakeContext();
        contexts.push(context);

        return context as unknown as AudioContext;
    }

    function read_pages(): readonly string[] {
        return pages;
    }

    const speaker = new Speaker({ create_context, read_pages, wanted: ref(false) });
    assert(!speaker.on.value, 'the sound begins by itself');
    assert(contexts.length === 0, 'the device is opened before anybody asks');

    return { contexts, missing, pages, speaker };
}

function list_touches({ contexts }: Booth): readonly string[] {
    assert(contexts.length === 1, 'the sound has one device');

    return at(contexts, 0).played
        .map(({ name }) => find_family(name))
        .filter((name) => TOUCHES.includes(name));
}

async function settle(): Promise<void> {
    for (let turn = 0; turn < TURNS; turn += 1) await Promise.resolve();
}

function show(speaker: Speaker, id: string, seconds: number, step = 0): void {
    assert(speaker.failure.value === '', 'the sound is broken already');
    assert(id.length > 0, 'a page has a name');
    assert(seconds > 0, 'a visit takes time');
    assert(step >= 0, 'the steps are counted from zero');

    const scene = speaker.overhear(id, find_scene(id));

    for (const now of list_moments(id, step, RATE, seconds)) scene.read(now);
}

async function wait_out(): Promise<void> {
    vi.advanceTimersByTime(RESTS);
    await settle();
}

beforeEach(() => {
    spyOn(globalThis, 'reportError').mockImplementation(mock());
    vi.useFakeTimers();
});

afterEach(() => {
    mock.restore();
    vi.useRealTimers();
});

describe('the switch', () => {
    test('nothing is loaded and nothing plays until somebody asks for it', async () => {
        const { contexts, speaker } = create_booth();
        show(speaker, FIRST, 1);
        speaker.move();
        speaker.turn(SECOND);
        await speaker.wake();
        await settle();

        expect(contexts).toHaveLength(0);
        expect(fetch).not.toHaveBeenCalled();
    });

    test('it turns the sound on, off, and on again with the same device', async () => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        show(speaker, FIRST, 1);
        await speaker.start(true);
        expect(contexts).toHaveLength(1);
        expect(speaker.on.value).toBe(true);
        expect(speaker.wanted.value).toBe(true);
        expect(at(contexts, 0).state).toBe('running');

        speaker.stop();
        await wait_out();
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);
        expect(at(contexts, 0).state).toBe('suspended');

        await speaker.start(true);
        expect(contexts).toHaveLength(1);
        expect(at(contexts, 0).state).toBe('running');
        expect(list_touches(booth)).toEqual(['strike', 'blow', 'strike']);
    });

    test('one press turns it on, and the next one turns it off', async () => {
        const { speaker } = create_booth();
        speaker.toggle();
        await settle();
        expect(speaker.on.value).toBe(true);
        expect(speaker.wanted.value).toBe(true);

        speaker.toggle();
        await wait_out();
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);
    });

    test('a visitor who comes back hears the place, not the match', async () => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        await speaker.start(false);
        show(speaker, FIRST, 1);

        expect(list_touches(booth)).toEqual([]);
        expect(at(contexts, 0).played.map(({ name }) => name)).toContain('air');
    });

    test('turning it off while it loads leaves it off', async () => {
        const { contexts, speaker } = create_booth();
        const started = speaker.start(true);
        speaker.stop();
        await started;
        await wait_out();

        expect(speaker.on.value).toBe(false);
        expect(speaker.failure.value).toBe('');
        expect(speaker.wanted.value).toBe(false);
        expect(at(contexts, 0).state).toBe('suspended');
    });

    test('leaving the page closes the device', async () => {
        const { contexts, speaker } = create_booth();
        await speaker.start(true);
        speaker.close();
        await settle();

        expect(at(contexts, 0).state).toBe('closed');
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(true);
    });
});

describe('the pages', () => {
    test('only the place of this page and the next one are loaded', async () => {
        const { pages, speaker } = create_booth();
        await speaker.start(true);
        await settle();
        expect(fetch).toHaveBeenCalledTimes(3);

        pages.splice(0, 2, SECOND, 'fuzzing');
        speaker.move();
        await settle();
        expect(fetch).toHaveBeenCalledTimes(3);

        pages.splice(0, 2, FIRST, SECOND);
        speaker.move();
        await settle();
        expect(fetch).toHaveBeenCalledTimes(4);
    });

    test('a step taps, and a page shuts and opens again', async () => {
        const booth = create_booth();
        const { speaker } = booth;
        await speaker.start(false);
        await settle();
        show(speaker, FIRST, 0.5);

        speaker.move();
        show(speaker, FIRST, 0.5, 1);
        expect(list_touches(booth)).toEqual(['tap']);

        speaker.turn(SECOND);
        show(speaker, FIRST, 0.3, 1);
        expect(list_touches(booth)).toEqual(['tap', 'shut']);

        show(speaker, SECOND, 0.5);
        expect(list_touches(booth)).toEqual(['tap', 'shut', 'part']);
    });

    test('turning back before the page has changed is no second page', async () => {
        const booth = create_booth();
        const { speaker } = booth;
        await speaker.start(false);
        await settle();
        show(speaker, FIRST, 0.5);

        speaker.turn(SECOND);
        speaker.turn(FIRST);
        show(speaker, FIRST, 0.5);
        expect(list_touches(booth)).toEqual(['shut']);
    });
});

describe('a still picture', () => {
    test('one look at the scene is enough for the place to be heard', async () => {
        const { contexts, speaker } = create_booth();
        const scene = speaker.overhear(FIRST, find_scene(FIRST));
        const clock = at(find_scene(FIRST).stills, 0);
        scene.read({ aspect: 1.6, before: 0, clock, left: 0, step: 0, time: clock });
        await speaker.start(false);
        await settle();

        const context = at(contexts, 0);
        const [air] = context.played;
        context.advance(20);

        expect(context.played.map(({ name }) => name)).toEqual(['air']);
        expect(read_loud(air?.way ?? [], context.currentTime)).toBeGreaterThan(1);
    });
});

describe('what the picture hears', () => {
    test('the scene stays the same scene, so the picture is not opened again', () => {
        const { speaker } = create_booth();
        const scene = find_scene(FIRST);
        const heard = speaker.overhear(FIRST, scene);

        expect(speaker.overhear(FIRST, scene)).toBe(heard);
        expect(heard.stills).toBe(scene.stills);
        expect(heard.lasts).toBe(scene.lasts);
    });

    test('the picture is the same with the sound and without it', () => {
        const { speaker } = create_booth();
        const scene = find_scene(FIRST);
        const heard = speaker.overhear(FIRST, scene);

        for (const now of list_moments(FIRST, 0, 4)) {
            expect(heard.read(now)).toEqual(scene.read(now));
        }
    });
});

describe('what goes wrong', () => {
    test.each([
        ['the effects', 'effects'],
        ['the place', 'forest'],
    ])('it says so when %s didn’t load, and the next try works', async (_, name) => {
        const { missing, speaker } = create_booth();
        missing.add(name);
        await speaker.start(true);
        await wait_out();
        expect(speaker.failure.value).toBe(LOST);
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);

        missing.clear();
        await speaker.start(true);
        expect(speaker.failure.value).toBe('');
        expect(speaker.on.value).toBe(true);
        expect(speaker.wanted.value).toBe(true);
    });

    test('the next place may fail, and the sound of this one goes on', async () => {
        const { contexts, missing, speaker } = create_booth();
        missing.add('caves');
        await speaker.start(true);
        await settle();
        show(speaker, FIRST, 2);

        expect(speaker.on.value).toBe(true);
        expect(speaker.failure.value).toBe('');
        expect(at(contexts, 0).played.map(({ name }) => name)).toContain('shutter-1');
    });

    test('a broken sound is switched off and the picture goes on', async () => {
        const { speaker } = create_booth();
        await speaker.start(true);
        spyOn(Sound.prototype, 'follow').mockImplementation(() => { throw new Error('broken'); });
        show(speaker, FIRST, 1);

        expect(speaker.on.value).toBe(false);
        expect(speaker.failure.value).toBe('The sound stopped.');
        expect(reportError).toHaveBeenCalledTimes(1);
    });
});
