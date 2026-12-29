import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import { PAGES, RULES, type Page } from '../content';
import { find_place, move_place, type Place } from '../place';
import { find_source } from '../scenes';

const NAMED = Object.freeze(PAGES.map((page, index) => [page.name, index, page] as const));
const STEP_TOTAL = PAGES.reduce((sum, { steps }) => sum + steps.length, 0);

const SUBJECTS = Object.freeze([
    'recursion',
    'upper bound',
    'initialization',
    'one sheet of paper',
    'two assertions per function',
    'smallest scope',
    'return value',
    'preprocessor',
    'one level of dereferencing',
    'zero warnings',
]);

function find_words({ lead, steps }: Page): readonly string[] {
    assert(lead.length > 0, 'the page has no lead');
    assert(steps.length > 0, 'the page has no steps');

    const words = [lead, ...steps.map(({ sentence }) => sentence)].filter(Boolean);
    assert(words.length > 0, 'the list of texts is empty');

    return words;
}

function walk(from: Place, stride: number): readonly Place[] {
    assert(from.step >= 0, 'the step index is negative');
    assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');

    const places = [from];

    for (let guard = 0; guard < 2 * STEP_TOTAL; guard += 1) {
        const next = move_place(places[places.length - 1] ?? from, stride);

        if (!next) break;

        places.push(next);
    }

    return places;
}

describe('the pages', () => {
    test('contain 10 rules between the opening and the closing', () => {
        const kinds = PAGES.map(({ kind }) => kind);

        expect(RULES).toHaveLength(10);
        expect(kinds).toEqual(['opening', ...RULES.map(({ kind }) => kind), 'closing']);
        expect(new Set(RULES.map(({ kind }) => kind))).toEqual(new Set(['rule']));
        expect(new Set(PAGES.map(({ id }) => id)).size).toBe(PAGES.length);
    });

    test.each(NAMED)('have the same number of steps as the scene: %s', (_, index, { steps }) => {
        const { scene: SceneFor } = find_source(index);

        expect(SceneFor.seconds).toHaveLength(steps.length);
        expect(new SceneFor(new World()).steps).toHaveLength(steps.length);
    });

    test.each(NAMED)('find_place returns the page for the id of %s', (_, index, { id }) => {
        expect(find_place(id)).toEqual({ page: index, step: 0 });
    });

    test('find_place returns the first page for an unknown id', () => {
        expect(find_place('no-such-rule')).toEqual({ page: 0, step: 0 });
    });
});

describe('the texts', () => {
    test('contain the 10 rules with the numbers and the order of the paper', () => {
        expect(SUBJECTS).toHaveLength(RULES.length);

        for (const [index, subject] of SUBJECTS.entries()) {
            const lead = RULES[index]?.lead ?? '';

            expect(lead).toStartWith(`Rule ${index + 1}: `);
            expect(lead).toContain(subject);
        }
    });

    test.each(NAMED)('end with a period and have paired backticks: %s', (_, index) => {
        for (const words of find_words(at(PAGES, index))) {
            expect(words).toBe(words.trim());
            expect(words).toEndWith('.');
            expect(words).not.toContain('  ');
            expect(words).not.toContain('\'');
            expect(words.split('`').length % 2).toBe(1);
        }
    });

    test.each(NAMED)('are different in each step of %s', (_, __, { kind, steps }) => {
        for (const key of ['name', 'picture', 'sentence'] as const) {
            expect(new Set(steps.map((step) => step[key])).size).toBe(steps.length);
        }

        const silent = steps.filter(({ sentence }) => sentence.length === 0);

        expect(steps.every(({ name, picture }) => name.length * picture.length > 0)).toBe(true);
        expect(silent).toHaveLength(kind === 'closing' ? 1 : 0);
    });
});

describe('move_place', () => {
    test('visits each step once and moves back in reverse order', () => {
        const there = walk({ page: 0, step: 0 }, 1);
        const back = walk(there[there.length - 1] ?? { page: 0, step: 0 }, -1);
        const returned = [...back].reverse();

        expect(there).toHaveLength(STEP_TOTAL);
        expect(returned).toEqual([...there]);
    });
});
