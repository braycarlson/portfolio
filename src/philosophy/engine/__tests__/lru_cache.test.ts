import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { LruCache } from '../lru_cache';
import { create_random } from '../random';
import { at } from '../vector';

const NAMES = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f']);
const TURNS = 400;

interface Visit {
    readonly created: readonly string[];
    readonly dropped: readonly string[];
    readonly kept: ReadonlySet<string>;
}

function visit(most: number, names: readonly string[]): Visit {
    assert(most > 0, 'the capacity of the cache is not positive');
    assert(names.length > 0, 'the list of names is empty');

    const created: string[] = [];
    const dropped: string[] = [];
    const cache = new LruCache<string>(most, (item) => { dropped.push(item); });

    for (const name of names) {
        const item = cache.take(name, () => {
            created.push(name);

            return name;
        });

        assert(item === name, 'the cache returned the item of a different name');
    }

    const kept = new Set(created.filter((name) => (
        created.filter((other) => other === name).length
            > dropped.filter((other) => other === name).length
    )));

    return { created, dropped, kept };
}

describe('LruCache', () => {
    test('contains only the last item with a capacity of 1', () => {
        const { created, dropped } = visit(1, ['a', 'a', 'b', 'a']);

        expect(created).toEqual(['a', 'b', 'a']);
        expect(dropped).toEqual(['a', 'b']);
    });

    test('drops the least recently used item first', () => {
        const { created, dropped } = visit(3, ['a', 'b', 'c', 'a', 'd', 'a', 'b']);

        expect(created).toEqual(['a', 'b', 'c', 'd', 'b']);
        expect(dropped).toEqual(['b', 'c']);
    });

    test.each([1, 2, 3, 5])('contains the %d most recently used items', (most) => {
        const random = create_random(most);

        const names = Array.from({ length: TURNS }, () => (
            at(NAMES, Math.floor(random() * NAMES.length))
        ));

        const recent = [...new Set(names.toReversed())].slice(0, most);

        expect(visit(most, names).kept).toEqual(new Set(recent));
    });
});
