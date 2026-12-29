import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import {
    find_next,
    is_lit,
    outline,
    type Entry,
    type Outline,
    type Part,
    type Scene,
} from '../outline';
import * as power_of_ten from '../power-of-ten/content';
import { find_place as find_rule } from '../power-of-ten/place';
import {
    find_story_after,
    HOME,
    POWER_OF_TEN,
    STORIES,
    TESTING,
    TIGERSTYLE,
    type Story,
} from '../stories';
import * as testing from '../testing/content';
import { find_place as find_test } from '../testing/place';
import * as tigerstyle from '../tigerstyle/content';
import { find_place as find_principle } from '../tigerstyle/place';

const LETTERS_MOST = 13;
const PROJECT = join(import.meta.dir, '../../..');

interface Told {
    readonly find_place: (id: string) => { readonly page: number; readonly step: number };
    readonly pages: readonly { readonly steps: readonly { readonly name: string }[] }[];
    readonly parts: readonly Part[];
    readonly row: number;
    readonly scenes: readonly Scene[];
    readonly story: Story;
}

const TOLD: readonly (readonly [string, Told])[] = Object.freeze([
    [POWER_OF_TEN.name, {
        find_place: find_rule,
        pages: power_of_ten.PAGES,
        parts: power_of_ten.PARTS,
        row: 36,
        scenes: power_of_ten.SCENES,
        story: POWER_OF_TEN,
    }],
    [TESTING.name, {
        find_place: find_test,
        pages: testing.PAGES,
        parts: testing.PARTS,
        row: 30,
        scenes: testing.PAGES,
        story: TESTING,
    }],
    [TIGERSTYLE.name, {
        find_place: find_principle,
        pages: tigerstyle.PAGES,
        parts: tigerstyle.PARTS,
        row: 30,
        scenes: tigerstyle.PAGES,
        story: TIGERSTYLE,
    }],
]);

function list_entries({ groups, opening }: Outline): readonly Entry[] {
    assert(groups.length > 0, 'the outline has no groups');
    assert(opening.index === 0, 'the index of the opening is not 0');

    return [opening, ...groups.flatMap(({ entries }) => entries)];
}

function read_shell({ href }: Story): string {
    assert(href.startsWith('/'), 'the address of the story does not start with a slash');

    return readFileSync(join(PROJECT, href, 'index.html'), 'utf8');
}

describe.each(TOLD)('the outline of %s', (_, told) => {
    const { find_place, parts, scenes, story } = told;
    const listed = outline(scenes, parts, story);

    test('lists each scene once in the order of the story', () => {
        const entries = list_entries(listed);

        expect(entries.map(({ index }) => index)).toEqual(scenes.map((__, index) => index));
        expect(entries.map(({ name }) => name)).toEqual(scenes.map(({ name }) => name));
        expect(listed.opening.name).toBe(story.name);
    });

    test('links each entry to the first step of its scene', () => {
        for (const { href, index } of list_entries(listed)) {
            expect(href).toStartWith('#');
            expect(find_place(href.slice(1))).toEqual({ page: index, step: 0 });
        }
    });

    test('has 1 group for each part with the scenes of that part', () => {
        const names = listed.groups.map(({ name }) => name).filter(Boolean);

        expect(names).toEqual(parts.map(({ name }) => name));

        for (const { entries, name } of listed.groups) {
            const part = parts.find((other) => other.name === name)?.id ?? null;

            expect(entries.length).toBeGreaterThan(0);
            expect(entries.every(({ index }) => at(scenes, index).part === part)).toBe(true);
        }
    });

    test('lists the other 2 stories', () => {
        expect(listed.others).toHaveLength(2);
        expect(new Set([story, ...listed.others])).toEqual(new Set(STORIES));
    });
});

describe.each(TOLD)('the navigation of %s', (_, { pages, parts, row, scenes, story }) => {
    test('links each scene to the next one and the last scene to the next story', () => {
        const [, ...entries] = list_entries(outline(scenes, parts, story));
        const ways = scenes.map((__, index) => find_next(scenes, index, story));
        const after = find_story_after(story);

        expect(ways).toEqual([
            ...entries.map(({ href, name }) => ({ href, kind: 'Next' as const, name })),
            { href: after.href, kind: 'Next story', name: after.name },
        ]);
    });

    test('is_lit returns true only for the opening and the last step of the story', () => {
        const last = pages.length - 1;

        const lit = pages.flatMap(({ steps }, index) => {
            const next = find_next(scenes, index, story);

            return steps.flatMap((__, step) => {
                return is_lit(next, step, steps.length) ? [[index, step]] : [];
            });
        });

        expect(lit).toEqual([[0, 0], [last, at(pages, last).steps.length - 1]]);
    });

    test('the step names of a scene fit in 1 row on a phone', () => {
        for (const { steps } of pages) {
            const letters = steps.map(({ name }) => name.length);

            if (steps.length === 1) continue;

            expect(Math.max(...letters)).toBeLessThanOrEqual(LETTERS_MOST);
            expect(letters.reduce((sum, count) => sum + count, 0)).toBeLessThanOrEqual(row);
            expect(steps.length).toBeLessThanOrEqual(5);
        }
    });
});

describe('the stories', () => {
    test.each(TOLD)('find_story_after visits each story and returns to %s', (_, { story }) => {
        const visited = [story];

        for (const _story of STORIES) {
            visited.push(find_story_after(at(visited, visited.length - 1)));
        }

        expect(new Set(visited)).toEqual(new Set(STORIES));
        expect(at(visited, STORIES.length)).toBe(story);
    });

    test.each(TOLD)('have a title and a link to the home page without scripts: %s', (_, told) => {
        const shell = read_shell(told.story);
        const [, notice = ''] = shell.split('<noscript>');
        const [words = ''] = notice.split('</noscript>');

        expect(shell).toContain(`<title>${told.story.name}</title>`);
        expect(words).toContain(`<a href="${HOME}">`);
    });
});
