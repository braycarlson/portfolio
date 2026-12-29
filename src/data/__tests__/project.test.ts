import { describe, expect, test } from 'bun:test';
import { HIDDEN, PINNED, PROJECT_META, SORT_ORDER } from '@/data/project';

const STORY_LENGTH_MAX = 340;

describe('the project data', () => {
    test('the sort order contains each project with a story once', () => {
        expect([...SORT_ORDER].sort()).toEqual(Object.keys(PROJECT_META).sort());
    });

    test('the sort order starts with the pinned projects', () => {
        expect(SORT_ORDER.slice(0, PINNED.length)).toEqual([...PINNED]);
    });

    test('a hidden project has no story', () => {
        expect(HIDDEN.filter((name) => name in PROJECT_META)).toEqual([]);
    });

    test('each story fits into the story box of the project modal', () => {
        const long = Object.entries(PROJECT_META)
            .filter(([, { story }]) => story.length > STORY_LENGTH_MAX)
            .map(([name]) => name);

        expect(long).toEqual([]);
    });
});
