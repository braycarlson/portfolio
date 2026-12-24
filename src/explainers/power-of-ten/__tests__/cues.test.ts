import { describe, expect, test } from 'bun:test';
import { Camera } from '@/explainers/engine/camera';
import { Playback } from '@/explainers/engine/playback';
import { at } from '@/explainers/engine/vector';
import { World } from '@/explainers/engine/world';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_place } from '../place';
import { find_source } from '../scenes';
import { listen_to, read_row } from './heard';
import { LAPTOP, layout_of } from './layouts';
import type { Layout } from '@/explainers/engine/framing';

const FRAME = 1 / 60;
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const TIMEOUT_MS = 30_000;

const WALKED = Object.freeze(['control-flow', 'return-values', 'all-ten'].map((slug) => {
    return [slug, find_place(slug).page] as const;
}));

function measure(): Layout {
    return layout_of(LAPTOP);
}

function open(page: number): Playback {
    assert(page < PAGES.length, 'there are fewer pages');

    const { scene } = find_source(page);

    return new Playback({ camera: new Camera(), measure, scene, world: new World() });
}

function read_light(playback: Playback, step: number): readonly number[] {
    assert(step < playback.scene.steps.length, 'the scene has no such step');

    playback.begin(step);

    return Array.from({ length: 480 }, () => {
        playback.advance(FRAME);

        return playback.scene.light;
    });
}

describe('every landing that can be seen can be heard, and nothing else sounds like one', () => {
    test.each(NAMED)('on the page %s', (_, page) => {
        const { causeless, silent, sounds } = listen_to(find_source(page));

        expect(silent).toEqual([]);
        expect(causeless).toEqual([]);
        expect(sounds.length).toBeGreaterThan(20);
        expect(Math.max(...sounds.map(({ force }) => force))).toBeLessThan(3.2);
    }, TIMEOUT_MS);
});

describe('the melody', () => {
    test.each(WALKED)('of %s goes along the row and ends in the bowl', (_, page) => {
        const row = read_row(listen_to(find_source(page)));

        expect(row.length).toBeGreaterThan(8);
        expect([...row]).toEqual(row.map((_stone, index) => index));
    }, TIMEOUT_MS);
});

describe('nothing is heard', () => {
    test.each(NAMED)('of a still picture of %s', (_, page) => {
        const playback = open(page);
        const { cues } = playback.world.pond;

        for (const step of playback.scene.steps.keys()) {
            playback.still(step);
            const taken = cues.take();

            expect(taken.cues).toEqual([]);
            expect(taken.cuts).toBe(true);
            expect(Object.values(taken.flows)).toEqual([0, 0, 0]);
        }
    }, TIMEOUT_MS);

    test('while a moment is looked for, whatever is passed on the way', () => {
        const playback = open(find_place('control-flow').page);
        playback.begin(0);
        playback.world.pond.cues.take();
        playback.seek({ seconds: 6, step: 1 });
        playback.chase(Infinity);
        const { cues, cuts } = playback.world.pond.cues.take();

        expect(playback.seeking).toBe(false);
        expect(cues).toEqual([]);
        expect(cuts).toBe(true);
    }, TIMEOUT_MS);
});

describe('the light on the page about pointers', () => {
    test('reaches the ball, except after a mirror was knocked', () => {
        const playback = open(find_place('pointers').page);

        const stills = playback.scene.steps.map((_, step) => {
            playback.still(step);

            return playback.scene.light;
        });

        const knocked = at(stills, 2);

        expect(stills.filter((_, step) => step !== 2).every((light) => light > 0.99)).toBe(true);
        expect(knocked).toBeLessThan(0.5);
        expect(knocked).toBeGreaterThan(0);
    }, TIMEOUT_MS);

    test('goes astray when the ball hits the mirror, and not before', () => {
        const playback = open(find_place('pointers').page);
        read_light(playback, 1);
        const lights = read_light(playback, 2);

        expect(at(lights, 0)).toBeGreaterThan(0.99);
        expect(at(lights, lights.length - 1)).toBeLessThan(0.5);
    }, TIMEOUT_MS);
});
