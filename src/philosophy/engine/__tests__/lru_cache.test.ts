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
    assert(most > 0, 'nothing is kept');
    assert(names.length > 0, 'nothing is asked for');

    const created: string[] = [];
    const dropped: string[] = [];
    const cache = new LruCache<string>(most, (item) => { dropped.push(item); });

    for (const name of names) {
        const item = cache.take(name, () => {
            created.push(name);

            return name;
        });

        assert(item === name, 'somebody got the item of another');
    }

    const kept = new Set(created.filter((name) => (
        created.filter((other) => other === name).length
            > dropped.filter((other) => other === name).length
    )));

    return { created, dropped, kept };
}

describe('what a cache keeps', () => {
    test('is nothing but the last item when there is room for one', () => {
        const { created, dropped } = visit(1, ['a', 'a', 'b', 'a']);

        expect(created).toEqual(['a', 'b', 'a']);
        expect(dropped).toEqual(['a', 'b']);
    });

    test('goes in the order in which it was last asked for', () => {
        const { created, dropped } = visit(3, ['a', 'b', 'c', 'a', 'd', 'a', 'b']);

        expect(created).toEqual(['a', 'b', 'c', 'd', 'b']);
        expect(dropped).toEqual(['b', 'c']);
    });

    test.each([1, 2, 3, 5])('are the last %d items that anybody asked for', (most) => {
        const random = create_random(most);

        const names = Array.from({ length: TURNS }, () => (
            at(NAMES, Math.floor(random() * NAMES.length))
        ));

        const recent = [...new Set(names.toReversed())].slice(0, most);

        expect(visit(most, names).kept).toEqual(new Set(recent));
    });
});
