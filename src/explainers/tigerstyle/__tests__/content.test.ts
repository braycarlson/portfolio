import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { PAGES, PARTS } from '../content';
import { find_place, move_place, type Place } from '../place';

const NAMED = Object.freeze(PAGES.map((page, index) => [page.name, index, page] as const));
const START: Place = Object.freeze({ page: 0, step: 0 });
const STEPS = PAGES.reduce((sum, { steps }) => sum + steps.length, 0);

const RULES = Object.freeze({
    experience: Object.freeze([
        'Simplicity and elegance',
        'Nouns and verbs',
        'Biodigital jazz',
    ]),
    performance: Object.freeze([
        'Primary colors',
        'Control plane, data plane',
        'Make the roads bigger',
        'Zero copy',
    ]),
    safety: Object.freeze([
        'NASA’s Power of Ten',
        'Explicit limits',
        'Static memory allocation',
        'Assertions',
        'Logical interfaces',
        'Dimensionality',
        'Zero dependencies',
        'Zero technical debt',
    ]),
});

function walk(from: Place, stride: number): readonly Place[] {
    assert(from.step >= 0, 'the steps are counted from zero');
    assert(Math.abs(stride) === 1, 'a walk goes one step at a time');

    const places = [from];

    for (let guard = 0; guard < 2 * STEPS; guard += 1) {
        const last = places[places.length - 1] ?? from;
        const next = move_place(last, stride);
        const stays = next.page === last.page && next.step === last.step;

        if (stays) break;

        places.push(next);
    }

    return places;
}

describe('the pages', () => {
    test('are the fifteen rules of TigerStyle in their order after an opening', () => {
        const [opening, ...rules] = PAGES;

        expect(opening?.part).toBeNull();
        expect(rules.map(({ name }) => name)).toEqual([
            ...RULES.safety,
            ...RULES.performance,
            ...RULES.experience,
        ]);
    });

    test.each(PARTS.map(({ id, name }) => [name, id] as const))('of %s are together', (_, id) => {
        const names = PAGES.filter(({ part }) => part === id).map(({ name }) => name);

        expect(names).toEqual([...RULES[id]]);
    });

    test.each(NAMED)('are found by their address: %s', (_, index, { id }) => {
        expect(find_place(id)).toEqual({ page: index, step: 0 });
        expect(encodeURIComponent(id)).toBe(id);
    });

    test('open at the start for an address that is not there', () => {
        expect(find_place('no-such-rule')).toEqual(START);
        expect(find_place('')).toEqual(START);
    });

    test.each(NAMED)('say something different on every step of %s', (_, index, { steps }) => {
        for (const key of ['heading', 'name', 'picture', 'text'] as const) {
            const words = steps.map((step) => step[key]);

            expect(new Set(words).size).toBe(steps.length);
            expect(words.every((word) => word.trim() === word)).toBe(true);
            expect(words.every((word) => word.length > 0)).toBe(true);
        }

        expect(steps).toHaveLength(index === 0 ? 1 : 3);
    });
});

describe('a walk through the site', () => {
    test('passes every step once, and the way back is the same walk', () => {
        const there = walk(START, 1);
        const back = walk(there[there.length - 1] ?? START, -1);
        const returned = [...back].reverse();

        expect(there).toHaveLength(STEPS);
        expect(returned).toEqual([...there]);
        expect(there.filter(({ step }) => step === 0)).toHaveLength(PAGES.length);
    });
});
