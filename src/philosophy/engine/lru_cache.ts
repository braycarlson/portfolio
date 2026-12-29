import { assert } from '@/assert';

export class LruCache<Item> {
    private readonly drop: (item: Item) => void;
    private readonly items = new Map<string, Item>();
    private readonly most: number;

    constructor(most: number, drop: (item: Item) => void) {
        assert(most > 0, 'the capacity of the cache is not positive');
        assert(typeof drop === 'function', 'the drop callback is not a function');

        this.drop = drop;
        this.most = most;
    }

    public take(name: string, create: () => Item): Item {
        assert(name.length > 0, 'the item name is empty');

        const { drop, items, most } = this;
        const known = items.get(name);
        items.delete(name);

        for (const [older, item] of [...items].slice(0, Math.max(0, items.size + 1 - most))) {
            items.delete(older);
            drop(item);
        }

        const item = known ?? create();
        items.set(name, item);
        assert(items.size <= most, 'the number of items exceeds the capacity');

        return item;
    }
}
