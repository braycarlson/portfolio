import { describe, expect, test } from 'bun:test';
import { create_random } from '@/explainers/engine/random';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_place } from '../place';
import { find_source } from '../scenes';
import { LAPTOP, layout_of, PHONE } from './layouts';
import { find_faults, type Visit } from './watch';
import type { SceneSource } from '@/explainers/engine/scene';

const CLICK_SECONDS = 0.2;
const JUMPS = 6;
const LAYOUT = layout_of(LAPTOP);
const LAYOUT_NARROW = layout_of(PHONE);
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const SEED = 2006;
const TIMEOUT_MS = 60_000;
const VISITS = 8;

const LAYOUTS = Object.freeze([['laptop', LAYOUT], ['phone', LAYOUT_NARROW]] as const);

function click_around({ scene }: SceneSource, seed: number): readonly Visit[] {
    assert(scene.seconds.length > 0, 'the scene has no steps');
    assert(Number.isInteger(seed), 'the seed is not a whole number');

    const random = create_random(seed);
    const total = scene.seconds.length;

    return Array.from({ length: VISITS }, () => {
        const patience = random();
        const calm = patience < 0.7 ? 3 : 14;
        const step = Math.floor(random() * total);

        return { from: null, seconds: 0.05 + random() * (patience < 0.4 ? 0.5 : calm), step };
    });
}

function click_twice(source: SceneSource): readonly Visit[] {
    assert(source.kit !== null, 'a scene needs something to be drawn with');

    return play_through(source).flatMap((visit) => [{ ...visit, seconds: CLICK_SECONDS }, visit]);
}

function jump_around({ scene }: SceneSource, seed: number): readonly Visit[] {
    assert(scene.seconds.length > 0, 'the scene has no steps');
    assert(Number.isInteger(seed), 'the seed is not a whole number');

    const random = create_random(seed);

    return Array.from({ length: JUMPS }, (_, index) => {
        const step = Math.floor(random() * scene.seconds.length);
        const from = random() * at(scene.seconds, step);
        const seconds = 0.05 + 3 * random();

        return { from: index % 3 === 2 ? null : from, seconds, step };
    });
}

function play_through({ scene }: SceneSource): readonly Visit[] {
    assert(scene.seconds.length > 0, 'the scene has no steps');

    return scene.seconds.map((seconds, step) => ({ from: null, seconds, step }));
}

describe.each(LAYOUTS)('on a %s, nothing overlaps, leaps, vanishes, or is cut off', (_, layout) => {
    test.each(NAMED)('while %s plays to the end', (_, index) => {
        const source = find_source(index);
        const visits = play_through(source);

        expect(find_faults(source, { framed: true, layout, visits })).toEqual([]);
    }, TIMEOUT_MS);
});

describe('nothing overlaps, leaps, or vanishes', () => {
    test.each(NAMED)('after a double click on every step of %s', (_, index) => {
        const source = find_source(index);
        const visits = click_twice(source);

        expect(find_faults(source, { framed: false, layout: LAYOUT, visits })).toEqual([]);
    }, TIMEOUT_MS);

    test('when Loop bounds is started again before its sunken stones are back up', () => {
        const visits = [
            { from: null, seconds: 11, step: 1 },
            { from: null, seconds: 0.9, step: 2 },
            { from: null, seconds: 5, step: 1 },
        ];

        const source = find_source(find_place('loop-bounds').page);

        expect(find_faults(source, { framed: false, layout: LAYOUT, visits })).toEqual([]);
    }, TIMEOUT_MS);

    test.each(NAMED)('while someone clicks around in %s', (_, index) => {
        const source = find_source(index);
        const visits = click_around(source, SEED + index);
        const layout = LAYOUT_NARROW;

        expect(find_faults(source, { framed: false, layout, visits })).toEqual([]);
    }, TIMEOUT_MS);

    test.each(NAMED)('after jumps on the timeline of %s', (_, index) => {
        const source = find_source(index);
        const visits = jump_around(source, SEED + index);

        expect(find_faults(source, { framed: false, layout: LAYOUT, visits })).toEqual([]);
    }, TIMEOUT_MS);
});
