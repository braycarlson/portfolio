import { describe, expect, test } from 'bun:test';
import { Camera } from '@/explainers/engine/camera';
import { MEASURES } from '@/explainers/engine/measures';
import { Playback } from '@/explainers/engine/playback';
import { at, distance } from '@/explainers/engine/vector';
import { World } from '@/explainers/engine/world';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_place } from '../place';
import { find_source } from '../scenes';
import { LAPTOP, layout_of } from './layouts';
import type { Layout } from '@/explainers/engine/framing';
import type { SceneClass } from '@/explainers/engine/scene';

const AFTER_SECONDS = 2;
const FRAME = 1 / 30;
const FRAMES_MAX = 2000;
const LANDS = 3;
const LATE_MAX = 9;
const LAYOUT = layout_of(LAPTOP);
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const TIMEOUT_MS = 30_000;

interface Played {
    readonly most: number;
    readonly seconds: number;
}

function count_landings({ world }: Playback): number {
    assert(world.movers.length > 0, 'the world is empty');

    return world.movers.flatMap(({ hits }) => hits.filter(({ speed }) => speed > LANDS)).length;
}

function count_seen({ world }: Playback): number {
    assert(world.balls.length > 0, 'the world has no balls');

    return world.balls.filter(({ size, spot }) => (size > 0 ? spot[1] > 0 : false)).length;
}

function measure(): Layout {
    return LAYOUT;
}

function open(scene: SceneClass): Playback {
    assert(scene.seconds.length > 0, 'the scene has no steps');

    return new Playback({ camera: new Camera(), measure, scene, world: new World() });
}

function play_out(playback: Playback): Played {
    assert(!playback.over, 'there is nothing left to play');
    assert(!playback.seeking, 'the playback is on its way to another moment');

    let most = 0;
    let seconds = 0;

    for (let guard = 0; guard < FRAMES_MAX; guard += 1) {
        playback.advance(FRAME);
        most = Math.max(most, count_seen(playback));
        seconds += FRAME;

        if (playback.over) break;
    }

    assert(playback.over, 'the step never ends');

    return { most, seconds };
}

describe('the last step of a page, opened first', () => {
    test.each(NAMED)('goes on until nothing lands any more on %s', (_, page) => {
        const { scene } = find_source(page);
        const step = scene.seconds.length - 1;
        const playback = open(scene);
        playback.begin(step);
        const { seconds } = play_out(playback);
        let landings = 0;

        for (let clock = 0; clock < AFTER_SECONDS; clock += FRAME) {
            playback.advance(FRAME);
            landings += count_landings(playback);
        }

        expect(landings).toBe(0);
        expect(seconds).toBeGreaterThan(at(scene.seconds, step) - FRAME);
        expect(seconds).toBeLessThan(at(scene.seconds, step) + LATE_MAX);
    }, TIMEOUT_MS);
});

describe('the raft that takes one too many, opened first', () => {
    test('has gone down with everyone before the step is over', () => {
        const playback = open(find_source(find_place('dynamic-memory').page).scene);
        playback.begin(1);
        const { most } = play_out(playback);

        expect(most).toBe(8);
        expect(count_seen(playback)).toBe(0);
        expect(playback.scene.over).toBe(true);
    }, TIMEOUT_MS);

    test('has gone down with everyone before a jump gets to the next one', () => {
        const playback = open(find_source(find_place('dynamic-memory').page).scene);
        playback.seek({ seconds: 0, step: 2 });
        playback.chase(Infinity);

        expect(playback.seeking).toBe(false);
        expect(playback.step).toBe(2);
        expect(count_seen(playback)).toBe(0);
    }, TIMEOUT_MS);
});

describe('the last loop, played in turn', () => {
    test('brings the ball into the bowl before its time is up', () => {
        const { scene } = find_source(find_place('loop-bounds').page);
        const playback = open(scene);

        const steps = scene.seconds.map((_, step) => {
            playback.begin(step);

            return play_out(playback).seconds;
        });

        for (const [step, seconds] of steps.entries()) {
            expect(Math.abs(seconds - at(scene.seconds, step))).toBeLessThan(2 * FRAME);
        }

        const { balls, leaving } = playback.world;

        const caught = balls.filter(({ size, spot }) => {
            return size > 0 ? distance(spot, MEASURES.glass_center) < MEASURES.glass_radius : false;
        });

        expect(caught).toHaveLength(1);
        expect(leaving).toBe(0);
    }, TIMEOUT_MS);
});

describe('a scene that never comes to an end', () => {
    test('is left after a while', () => {
        const { scene } = find_source(0);
        const playback = open(scene);
        Object.defineProperty(playback.scene, 'over', { value: false });
        playback.begin(0);
        const late = play_out(playback).seconds - at(scene.seconds, 0);

        expect(playback.over).toBe(true);
        expect(late).toBeGreaterThan(LATE_MAX);
        expect(late).toBeLessThan(2 * LATE_MAX);
    }, TIMEOUT_MS);
});
