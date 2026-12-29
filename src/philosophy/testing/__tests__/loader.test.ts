import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Loader } from '../engine/loader';

class FakeImage {
    public closed = false;
    public readonly name: string;

    constructor(name: string) {
        assert(name.length > 0, 'the picture name is empty');

        this.name = name;
    }

    public close(): void {
        assert(!this.closed, 'the picture is already closed');

        this.closed = true;
    }
}

function open_loader(broken: readonly string[] = []): {
    readonly loader: Loader;
    readonly made: FakeImage[];
    readonly read: string[];
} {
    assert(new Set(broken).size === broken.length, 'the list of broken pictures has duplicates');

    const failing = new Set(broken);
    const made: FakeImage[] = [];
    const read: string[] = [];

    const loader = new Loader(async (name) => {
        read.push(name);

        if (failing.delete(name)) throw new Error(`${name} did not load`);

        const image = new FakeImage(name);
        made.push(image);

        return image as unknown as ImageBitmap;
    });

    return { loader, made, read };
}

describe('Loader', () => {
    test('request reads each picture immediately and only once', async () => {
        const { loader, read } = open_loader();
        loader.request(['sky', 'ground']);
        loader.request(['ground', 'cat']);
        expect(read).toEqual(['sky', 'ground', 'cat']);

        const image = await loader.take('ground') as unknown as FakeImage;
        expect(image.name).toBe('ground');
        expect(read).toHaveLength(3);
    });

    test('reads a picture on demand if it was not requested', async () => {
        const { loader, read } = open_loader();
        const image = await loader.take('cat') as unknown as FakeImage;
        expect(image.name).toBe('cat');
        expect(read).toEqual(['cat']);
    });

    test('returns a picture once and reads it again for the next call', async () => {
        const { loader, read } = open_loader();
        const first = await loader.take('cat');
        const second = await loader.take('cat');
        expect(second).not.toBe(first);
        expect(read).toEqual(['cat', 'cat']);
    });

    test('returns different images to 2 simultaneous calls', async () => {
        const { loader, read } = open_loader();
        loader.request(['cat']);
        const [first, second] = await Promise.all([loader.take('cat'), loader.take('cat')]);
        first?.close();
        expect((second as unknown as FakeImage).closed).toBeFalse();
        expect(read).toEqual(['cat', 'cat']);
    });

    test('reads a picture again after a failed attempt', async () => {
        const { loader } = open_loader(['cat']);
        loader.request(['cat']);
        await expect(loader.take('cat')).rejects.toThrow('cat did not load');
        await Bun.sleep(0);

        const image = await loader.take('cat') as unknown as FakeImage;
        expect(image.name).toBe('cat');
    });

    test('clear closes the pictures that were not returned', async () => {
        const { loader, made } = open_loader(['dog']);
        loader.request(['sky', 'dog', 'cat']);
        const taken = await loader.take('sky') as unknown as FakeImage;
        loader.clear();
        await Bun.sleep(0);
        expect(taken.closed).toBeFalse();
        expect(made.filter(({ closed }) => closed).map(({ name }) => name)).toEqual(['cat']);
    });
});
