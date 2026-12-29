import { assert } from '@/assert';

const IMAGES_MAX = 256;

export type Reader = (name: string) => Promise<ImageBitmap>;

export class Loader {
    private readonly images = new Map<string, Promise<ImageBitmap>>();
    private readonly read: Reader;

    constructor(read: Reader) {
        assert(typeof read === 'function', 'the read callback is not a function');

        this.read = read;
    }

    public clear(): void {
        const images = [...this.images.values()];
        this.images.clear();
        assert(this.images.size === 0, 'the map of images is not empty');

        void Promise.allSettled(images).then((made) => {
            for (const image of made) {
                if (image.status === 'fulfilled') image.value.close();
            }
        });
    }

    public request(names: readonly string[]): void {
        assert(names.length > 0, 'the list of picture names is empty');

        for (const name of names) {
            if (this.images.has(name)) continue;

            const image = this.read(name);
            this.images.set(name, image);

            image.catch(() => {
                if (this.images.get(name) === image) this.images.delete(name);
            });
        }

        assert(this.images.size <= IMAGES_MAX, 'the number of images exceeds the maximum');
    }

    public async take(name: string): Promise<ImageBitmap> {
        assert(name.length > 0, 'the picture name is empty');

        this.request([name]);
        const image = this.images.get(name);
        assert(image !== undefined, `the image ${name} is missing`);
        this.images.delete(name);

        return image;
    }
}
