import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Gpu, Layers } from './gpu';
import type { Loader } from './loader';
import type { Sprite } from './moment';
import type { Queue } from './queue';
import { SHEETS } from './sheets';
import { LAYERS, name_strip, STRIPS } from './strips';

const LEVELS = 3;
const RELIEF_SHARE = 0.5;

export const PAGE = 1024;

export interface Supply {
    readonly loader: Loader;
    readonly queue: Queue;
}

export class Atlas {
    public readonly colors: Layers;
    public readonly reliefs: Layers;
    private readonly asked = new Set<number>();
    private readonly gpu: Gpu;
    private readonly supply: Supply;
    private readonly waiting = new Map<number, Promise<void>>();

    constructor(gpu: Gpu, supply: Supply) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(LAYERS > 0, 'there are no pages');
        assert(supply.loader !== null, 'nobody loads the pictures');

        const { RGBA8, SRGB8_ALPHA8 } = gpu.gl;
        const large = { height: PAGE, width: PAGE };
        const small = { height: PAGE * RELIEF_SHARE, width: PAGE * RELIEF_SHARE };
        this.gpu = gpu;
        this.supply = supply;
        this.colors = gpu.create_layers(large, LAYERS, SRGB8_ALPHA8, LEVELS);
        this.reliefs = gpu.create_layers(small, LAYERS, RGBA8, LEVELS);
    }

    public complete(sprites: readonly Sprite[], warn: (error: unknown) => void): void {
        assert(sprites.length > 0, 'nobody is there');
        assert(typeof warn === 'function', 'nobody hears about a failure');

        for (const { frame, sheet } of sprites) {
            const { strip } = at(SHEETS[sheet].frames, frame);

            if (!this.asked.has(strip)) this.load([strip]).catch(warn);
        }
    }

    public async load(strips: readonly number[]): Promise<void> {
        assert(strips.length > 0, 'there is nothing to load');
        assert(strips.every((strip) => strip in STRIPS), 'there is no such strip');

        await Promise.all(strips.map((strip) => {
            const known = this.waiting.get(strip);

            if (known) return known;

            const loaded = this.fetch(strip);
            this.asked.add(strip);
            this.waiting.set(strip, loaded);
            loaded.catch(() => { this.waiting.delete(strip); });

            return loaded;
        }));
    }

    private async fetch(strip: number): Promise<void> {
        assert(strip in STRIPS, 'there is no such strip');

        const { layer, tall, top } = at(STRIPS, strip);
        const { color, relief } = name_strip(strip);
        assert(layer < LAYERS, 'the strip lies on no page');
        assert(top + tall <= PAGE, 'the strip is too long for its page');

        await Promise.all([
            this.fill(this.colors, color, { layer, top }),
            this.fill(this.reliefs, relief, { layer, top: top * RELIEF_SHARE }),
        ]);
    }

    private async fill(
        texture: Layers,
        name: string,
        spot: { readonly layer: number; readonly top: number },
    ): Promise<void> {
        assert(texture.levels > 0, 'a stack has at least one level');
        assert(name.length > 0, 'a picture has a name');
        assert(Number.isInteger(spot.top), 'the strip begins between two rows');

        const image = await this.supply.loader.take(name);

        await this.supply.queue.add(() => {
            this.gpu.fill_layer(texture, spot, image);
            image.close();
        });
    }
}
