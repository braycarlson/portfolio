import { assert } from '@/assert';

export class LruCache<Item> {
    private readonly drop: (item: Item) => void;
    private readonly items = new Map<string, Item>();
    private readonly most: number;

    constructor(most: number, drop: (item: Item) => void) {
        assert(most > 0, 'a cache keeps at least one item');
        assert(typeof drop === 'function', 'nobody clears away what is no longer kept');

        this.drop = drop;
        this.most = most;
    }

    public take(name: string, create: () => Item): Item {
        assert(name.length > 0, 'an item has a name');

        const { drop, items, most } = this;
        const known = items.get(name);
        items.delete(name);

        for (const [older, item] of [...items].slice(0, Math.max(0, items.size + 1 - most))) {
            items.delete(older);
            drop(item);
        }

        const item = known ?? create();
        items.set(name, item);
        assert(items.size <= most, 'the cache keeps too much');

        return item;
    }
}
