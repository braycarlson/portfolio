import { afterEach, describe, expect, mock, spyOn, test, type Mock } from 'bun:test';
import { ref } from 'vue';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { FRAME } from './chance';
import { FakeContext, read_loud } from './club';
import { open_files } from './fakes';
import { Sound } from '../sound/sound';
import { Speaker } from '../sound/speaker';
import table from '../sound/house.json';
import type { Moment } from '../sound/cue';

const FIRST = 'power-of-ten';
const SECOND = 'explicit-limits';
const TURNS = 50;

interface Alarm {
    readonly call: () => void;
    readonly seconds: number;
}

interface Booth {
    readonly alarms: Alarm[];
    readonly contexts: FakeContext[];
    readonly missing: Set<string>;
    readonly prepare: Mock<Sound['prepare']>;
    readonly replay: Mock<() => void>;
    readonly speaker: Speaker;
}

function create_booth(): Booth {
    const alarms: Alarm[] = [];
    const contexts: FakeContext[] = [];
    const missing = new Set<string>();
    const prepare = spyOn(Sound.prototype, 'prepare');
    const replay = mock();

    function create_context(): AudioContext {
        const context = new FakeContext();
        contexts.push(context);

        return context as unknown as AudioContext;
    }

    function read_pages(): readonly string[] {
        return [FIRST, SECOND];
    }

    open_files(missing);
    spyOn(globalThis, 'reportError').mockImplementation(mock());
    spyOn(globalThis, 'setTimeout').mockImplementation(((call: () => void, late: number) => {
        alarms.push({ call, seconds: late / 1000 });
    }) as typeof setTimeout);

    const speaker = new Speaker({ create_context, read_pages, replay, wanted: ref(false) });

    return { alarms, contexts, missing, prepare, replay, speaker };
}

function create_moment(time: number, id: string, step: number): Moment {
    assert(time >= 0, 'time ran backwards');
    assert(id.length > 0, 'a page has a name');
    assert(step >= 0, 'the steps are counted from zero');

    return {
        clock: time,
        id,
        leaving: false,
        since: time,
        started: time,
        step,
        still: false,
        world: time,
    };
}

function find_newest({ contexts }: Booth): FakeContext {
    assert(contexts.length > 0, 'there is no sound');

    return at(contexts, contexts.length - 1);
}

function list_names({ contexts }: Booth): readonly string[] {
    assert(contexts.length > 0, 'there is no sound');

    return at(contexts, 0).sung.map(({ source }) => {
        const found = Object.entries(table).find(([, { from, long }]) => (
            source.from >= from - 1e-6 && source.from < from + long
        ));

        return found?.[0] ?? '';
    });
}

function play(booth: Booth, id = FIRST, step = 0): void {
    assert(booth.speaker !== null, 'nobody plays');
    assert(id.length > 0, 'a page has a name');
    assert(step >= 0, 'the steps are counted from zero');

    const context = find_newest(booth);

    for (let time = 0; time < 3; time += FRAME) {
        booth.speaker.follow(create_moment(time, id, step));
        context.advance(FRAME);
    }
}

async function ring(booth: Booth): Promise<readonly number[]> {
    assert(booth.alarms !== null, 'nobody waits');

    const context = find_newest(booth);
    const due = booth.alarms.splice(0);

    for (const { call, seconds } of due) {
        context.advance(seconds);
        call();
    }

    await settle(booth);

    return due.map(({ seconds }) => seconds);
}

async function settle({ prepare }: Booth): Promise<void> {
    assert(prepare.mock.calls.length > 0, 'nothing is loaded');

    for (let turn = 0; turn < TURNS; turn += 1) {
        await Promise.allSettled(prepare.mock.results.map(({ value }) => value));
    }
}

afterEach(() => { mock.restore(); });

describe('the switch', () => {
    test('starts the page again, sets the needle down, and then the music', async () => {
        const booth = create_booth();
        const { contexts, replay, speaker } = booth;

        expect(contexts).toEqual([]);
        await speaker.start(true);

        expect(contexts.length).toBe(1);
        expect(replay).toHaveBeenCalledTimes(1);
        expect(speaker.on.value).toBe(true);
        expect(speaker.wanted.value).toBe(true);
        expect(speaker.failure.value).toBe('');
        expect(list_names(booth)).toEqual(['needle']);

        play(booth);

        expect(at(contexts, 0).sung.length).toBeGreaterThan(3);
    });

    test('starts without either for a visitor who comes back', async () => {
        const booth = create_booth();
        const { contexts, replay, speaker } = booth;
        await speaker.start(false);

        expect(replay).not.toHaveBeenCalled();
        expect(at(contexts, 0).sung).toEqual([]);

        play(booth);

        expect(at(contexts, 0).sung.length).toBeGreaterThan(2);
    });

    test('lifts the needle, fades, and then rests', async () => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        await speaker.start(true);
        play(booth);
        speaker.stop();

        const context = at(contexts, 0);
        const fading = [0, 0.1, 0.2, 0.34].map((late) => Math.max(
            ...context.sung.map(({ way }) => read_loud(way, context.time + late)),
        ));

        expect(at(fading, 0)).toBeGreaterThan(0.5);
        expect(at(fading, 1)).toBeLessThan(at(fading, 0) * 0.5);
        expect(at(fading, 1)).toBeGreaterThan(at(fading, 0) * 0.1);
        expect(at(fading, 3)).toBeLessThan(at(fading, 0) * 0.05);
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);
        expect(list_names(booth).at(-1)).toBe('lift');

        const fades = await ring(booth);

        expect(fades).toEqual([0.35]);
        expect(context.state).toBe('running');

        const tails = await ring(booth);

        expect(tails).toEqual([2.2]);
        expect(context.state).toBe('suspended');

        const { length } = context.sung;
        play(booth);

        expect(context.sung.length).toBe(length);
    });

    test.each([
        ['while it fades, and the room goes on', 0, 1],
        ['while the room still rings', 1, 2],
        ['when it is quiet', 2, 2],
    ])('can be switched on again %s', async (_, rings, rooms) => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        await speaker.start(true);
        play(booth);
        speaker.stop();

        for (let index = 0; index < rings; index += 1) await ring(booth);

        await speaker.start(true);
        await ring(booth);
        await ring(booth);

        const { length } = at(contexts, 0).sung;
        play(booth);

        expect(contexts.map(({ state }) => state)).toEqual(['running']);
        expect(speaker.on.value).toBe(true);
        expect(at(contexts, 0).sung.length).toBeGreaterThan(length);
        expect(list_names(booth).filter((name) => name === 'air').length).toBe(rooms);
    });

    test('turns the sound off with one press, and on again with the next one', async () => {
        const booth = create_booth();
        const { speaker } = booth;
        await speaker.start(true);
        speaker.toggle();
        await ring(booth);
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);

        speaker.toggle();
        await ring(booth);
        expect(speaker.on.value).toBe(true);
        expect(speaker.wanted.value).toBe(true);
    });

    test('sets one needle down, however fast it is pressed', async () => {
        const booth = create_booth();
        const { contexts, replay, speaker } = booth;
        const first = speaker.start(true);
        speaker.stop();
        const second = speaker.start(true);
        await Promise.all([first, second]);

        expect(contexts.length).toBe(1);
        expect(replay).toHaveBeenCalledTimes(1);
        expect(list_names(booth)).toEqual(['needle']);
        expect(speaker.on.value).toBe(true);
    });

    test('stays off when it is switched off while the sound still loads', async () => {
        const booth = create_booth();
        const { contexts, replay, speaker } = booth;
        const opening = speaker.start(true);
        speaker.stop();
        await opening;
        await ring(booth);
        await ring(booth);

        expect(speaker.on.value).toBe(false);
        expect(replay).not.toHaveBeenCalled();
        expect(at(contexts, 0).sung).toEqual([]);
        expect(at(contexts, 0).state).toBe('suspended');
    });
});

describe('when the page goes', () => {
    test.each([
        ['while it plays', 0],
        ['while it fades', 0.5],
        ['when it has been switched off for long', 3],
    ])('the sound is put away for good %s', async (_, off) => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        await speaker.start(true);
        play(booth);

        if (off > 0) speaker.stop();

        for (let index = 1; index < off; index += 1) await ring(booth);

        speaker.close();
        speaker.close();
        await settle(booth);
        await ring(booth);
        await ring(booth);

        const { length } = at(contexts, 0).sung;
        play(booth);

        expect(contexts.map(({ state }) => state)).toEqual(['closed']);
        expect(speaker.on.value).toBe(false);
        expect(at(contexts, 0).sung.length).toBe(length);
    });

    test('the sound is put away although it still loads', async () => {
        const booth = create_booth();
        const { contexts, replay, speaker } = booth;
        const opening = speaker.start(true);
        speaker.close();
        await opening;
        await settle(booth);
        await ring(booth);
        await ring(booth);

        expect(contexts.map(({ state }) => state)).toEqual(['closed']);
        expect(at(contexts, 0).sung).toEqual([]);
        expect(replay).not.toHaveBeenCalled();
    });

    test('it can be switched on again when the page is back', async () => {
        const booth = create_booth();
        const { contexts, speaker } = booth;
        await speaker.start(true);
        play(booth);
        speaker.close();
        await settle(booth);
        await speaker.start(true);
        play(booth);

        expect(contexts.map(({ state }) => state)).toEqual(['closed', 'running']);
        expect(speaker.on.value).toBe(true);
        expect(at(contexts, 1).sung.length).toBeGreaterThan(1);
    });
});

describe('when a recording is missing', () => {
    test.each([
        ['of the club', 'house.webm', ['closed', 'running']],
        ['of the page', `${FIRST}/sound.webm`, ['running']],
    ])('%s, the page says so and the next try works', async (_, file, states) => {
        const { contexts, missing, replay, speaker } = create_booth();
        missing.add(file);
        await speaker.start(true);

        expect(speaker.failure.value).toBe('The sound didn’t load.');
        expect(speaker.on.value).toBe(false);
        expect(speaker.wanted.value).toBe(false);
        expect(replay).not.toHaveBeenCalled();

        missing.clear();
        await speaker.start(true);

        expect(speaker.failure.value).toBe('');
        expect(speaker.on.value).toBe(true);
        expect(replay).toHaveBeenCalledTimes(1);
        expect(contexts.map(({ state }) => String(state))).toEqual(states);
    });

    test('of a later page, the room goes on and the page is tried again', async () => {
        const booth = create_booth();
        const { contexts, missing, speaker } = booth;
        missing.add(`${SECOND}/sound.webm`);
        await speaker.start(true);
        await settle(booth);
        play(booth);

        const { sung } = at(contexts, 0);
        const { length } = sung;
        play(booth, SECOND);

        const left = sung.filter(({ source }) => source.ends === Infinity);

        expect(sung.length).toBe(length);
        expect(left.length).toBeGreaterThan(0);
        expect(left.every(({ source }) => source.loop)).toBe(true);
        expect(speaker.failure.value).toBe('');
        expect(speaker.on.value).toBe(true);

        missing.clear();
        speaker.move('tap');
        await settle(booth);

        const before = sung.length;
        play(booth, SECOND);

        expect(sung.length).toBeGreaterThan(before);
    });
});

describe('the picture', () => {
    test('goes on when the sound breaks, and the page says so once', async () => {
        const booth = create_booth();
        const { speaker } = booth;
        await speaker.start(true);
        play(booth);
        play(booth, FIRST, 9);

        expect(speaker.failure.value).toBe('The sound stopped.');
        expect(speaker.on.value).toBe(false);
        expect(reportError).toHaveBeenCalledTimes(1);
    });

    test('needs no sound at all', () => {
        const { contexts, speaker } = create_booth();
        speaker.follow(create_moment(0, FIRST, 0));
        speaker.move('tap');
        speaker.rest();
        speaker.wake();
        speaker.close();

        expect(contexts).toEqual([]);
    });
});

test('every touch sounds a little different from the one before', async () => {
    const booth = create_booth();
    const { speaker } = booth;
    await speaker.start(false);

    for (let index = 0; index < 6; index += 1) speaker.move('tap');

    const names = list_names(booth);

    expect(names.length).toBe(6);
    expect(names.every((name) => name.startsWith('tap-'))).toBe(true);
    expect(new Set(names).size).toBe(4);
    expect(names.every((name, index) => name !== names[index - 1])).toBe(true);
});
