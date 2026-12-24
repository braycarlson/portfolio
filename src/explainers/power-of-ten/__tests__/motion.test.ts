import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_place } from '../place';
import { find_source } from '../scenes';
import { record_motion } from './motion';

const FAR = 2.5;
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const SHARE_FAR = 0.36;
const SHARE_NEAR = 0.45;

const LESSON_STEPS = Object.freeze([
    { place: 'loop-bounds', steps: [2] },
    { place: 'dynamic-memory', steps: [3, 4] },
    { place: 'return-values', steps: [3] },
    { place: 'warnings', steps: [3] },
]);

function find_lessons(index: number): readonly number[] {
    assert(index < PAGES.length, 'there is no such page');

    const lesson = LESSON_STEPS.find(({ place }) => find_place(place).page === index);
    const steps = lesson?.steps ?? [];
    assert(steps.length <= 2, 'a ball that waits this often only stops');

    return steps;
}

describe.each(NAMED)('in %s', (_, index) => {
    const { landings, slips, stops } = record_motion(find_source(index));

    test('no ball stops on its way, except where the lesson asks it to', () => {
        expect(stops).toEqual([...find_lessons(index)]);
    });

    test('every ball lands near the middle of its stone', () => {
        const near = landings.filter(({ far }) => far <= FAR).map(({ share }) => share);
        const wide = landings.filter(({ far }) => far > FAR).map(({ share }) => share);

        expect(Math.max(0, ...near)).toBeLessThan(SHARE_NEAR);
        expect(Math.max(0, ...wide)).toBeLessThan(SHARE_FAR);
    });

    test('whatever goes under moves the water, and nothing else opens it', () => {
        expect(slips).toEqual([]);
    });
});
