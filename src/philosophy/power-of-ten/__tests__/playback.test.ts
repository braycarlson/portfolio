import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Camera } from '@/philosophy/engine/camera';
import { Playback, type Moment } from '@/philosophy/engine/playback';
import { create_random, type Random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import { LAPTOP, layout_of } from './layouts';
import type { Layout } from '@/philosophy/engine/framing';

const FRAME = 1 / 60;
const FRAMES_MAX = 20_000;
const LAYOUT = layout_of(LAPTOP);
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const SLICE_MS = 1e-6;
const STONE_SUNK = -0.6;
const TIMEOUT_MS = 60_000;

function arrive(playback: Playback, budget: number): number {
    assert(playback.seeking, 'the playback is not seeking');
    assert(budget > 0, 'the time budget is not positive');

    let calls = 0;

    while (playback.seeking) {
        assert(calls < FRAMES_MAX, 'the seek is not over after the maximum number of calls');

        playback.chase(budget);
        calls += 1;
    }

    assert(calls > 0, 'the number of calls is not positive');

    return calls;
}

function capture({ scene, step, world }: Playback): readonly number[] {
    assert(scene.steps.length > step, 'the step index is out of range');
    assert(world.movers.length > 0, 'the world has no movers');

    const { movers, stones } = world;

    const seen = movers.flatMap(({ size, spot, turn }) => {
        return size > 0 ? [size, ...spot, ...turn] : new Array<number>(8).fill(0);
    });

    const slabs = Array.from({ length: stones.count }, (_, index) => {
        const { center } = stones.slab(index);

        return center[1] > STONE_SUNK ? center : [0, 0, 0];
    });

    return [step, scene.active ?? -1, stones.count, ...scene.focus, ...seen, ...slabs.flat()];
}

function compare(shown: Playback, wanted: Playback, digits: number): void {
    assert(shown !== wanted, 'the 2 playbacks are the same object');
    assert(digits > 0, 'the number of digits is not positive');

    const parts = capture(wanted);
    expect(capture(shown)).toHaveLength(parts.length);

    for (const [part, value] of capture(shown).entries()) {
        expect(value).toBeCloseTo(at(parts, part), digits);
    }
}

function measure(): Layout {
    return LAYOUT;
}

function open(index: number): Playback {
    assert(index < PAGES.length, 'the page index is out of range');

    const { scene } = find_source(index);

    return new Playback({ camera: new Camera(), measure, scene, world: new World() });
}

function pick_moment(index: number, random: Random): Moment {
    assert(index < PAGES.length, 'the page index is out of range');
    assert(typeof random === 'function', 'the random source is not a function');

    const { seconds } = find_source(index).scene;
    const step = Math.floor(random() * seconds.length);

    return { seconds: random() * at(seconds, step), step };
}

function play(playback: Playback, seconds: number): void {
    assert(!playback.seeking, 'the playback is still seeking');
    assert(seconds >= 0, 'the number of seconds is negative');

    let left = seconds;

    while (left > 0) {
        playback.advance(Math.min(left, FRAME));
        left -= FRAME;
    }
}

describe.each(NAMED)('a seek to a moment of %s', (_, index) => {
    const { seconds } = find_source(index).scene;
    const moment = pick_moment(index, create_random(71 + index));

    test('results in the same state as playback up to the moment', () => {
        const jumped = open(index);
        jumped.seek(moment);
        arrive(jumped, Infinity);

        const played = open(index);
        const before = Math.max(0, moment.step - 1);
        played.begin(before);

        if (before < moment.step) {
            play(played, at(seconds, before));
            played.begin(moment.step);
        }

        play(played, moment.seconds);

        expect(jumped.step).toBe(moment.step);
        expect(jumped.share).toBeCloseTo(moment.seconds / at(seconds, moment.step), 6);
        compare(jumped, played, 6);
    }, TIMEOUT_MS);

    test('does not depend on the earlier state or on the time budget', () => {
        const last = seconds.length - 1;
        const fresh = open(index);
        fresh.seek(moment);
        arrive(fresh, Infinity);

        const used = open(index);
        const random = create_random(5 + index);

        for (let guard = 0; guard < 2; guard += 1) {
            used.begin(pick_moment(index, random).step);
            play(used, 0.1 + 4 * random());
        }

        used.begin(last);
        play(used, Math.min(at(seconds, last), moment.seconds + 0.5));
        used.seek({ seconds: moment.seconds, step: moment.step });
        const calls = arrive(used, SLICE_MS);

        expect(calls).toBeGreaterThan(1);
        expect(used.share).toBe(fresh.share);
        compare(used, fresh, 1);
    }, TIMEOUT_MS);

    test('continues from the current state if the moment is later', () => {
        const [near, far] = [0.3, 0.7].map((share) => share * at(seconds, moment.step));
        const jumped = open(index);
        jumped.begin(moment.step);
        play(jumped, near ?? 0);
        jumped.seek({ seconds: far ?? 0, step: moment.step });
        arrive(jumped, SLICE_MS);

        const played = open(index);
        played.begin(moment.step);
        play(played, near ?? 0);
        play(played, (far ?? 0) - (near ?? 0));
        compare(jumped, played, 6);
    }, TIMEOUT_MS);
});

describe('Playback', () => {
    test('share increases from 0 to 1 during each step', () => {
        const playback = open(1);
        const { seconds } = find_source(1).scene;

        for (const [step, length] of seconds.entries()) {
            playback.begin(step);

            expect(playback.share).toBe(0);

            play(playback, length / 4);

            expect(playback.share).toBeCloseTo(0.25, 6);

            play(playback, length);

            expect(playback.share).toBe(1);
        }
    });

    test('begin cancels a seek and starts the step', () => {
        const playback = open(1);
        playback.seek({ seconds: 5, step: 2 });
        playback.chase(SLICE_MS);

        expect(playback.seeking).toBe(true);

        playback.begin(1);

        expect(playback.seeking).toBe(false);
        expect(playback.step).toBe(1);
        expect(playback.share).toBe(0);
    });
});
