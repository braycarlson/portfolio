import { assert } from '@/assert';
import type { Pair } from '@/philosophy/engine/vector';
import type { Supply } from './atlas';
import type { Gpu, Texture } from './gpu';
import type { AreaName } from './moment';
import { name_land } from './strips';

const LEVELS = 6;

export interface Flat {
    readonly image: Texture;
    readonly size: Pair;
}

export interface Land {
    readonly curtain: Flat;
    readonly ground: Flat;
    readonly ground_relief: Flat;
}

export class Scenery {
    public readonly leaves: Flat;
    private readonly flats = new Map<string, Promise<Flat>>();
    private readonly gpu: Gpu;
    private readonly lands = new Map<AreaName, Land>();
    private readonly supply: Supply;

    constructor(gpu: Gpu, leaves: Flat, supply: Supply) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(leaves.size[0] > 0, 'the width of the leaves texture is not positive');
        assert(supply.loader !== null, 'the loader is null');

        this.gpu = gpu;
        this.leaves = leaves;
        this.supply = supply;
    }

    public static async open(gpu: Gpu, supply: Supply, area: AreaName): Promise<Scenery> {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(supply.queue.rushes, 'the queue is not in rush mode');
        assert(area.length > 0, 'the area name is empty');

        const leaves = await load_flat(gpu, supply, 'leaves', gpu.gl.RGBA8);
        const scenery = new Scenery(gpu, leaves, supply);
        await Promise.allSettled([scenery.load(area)]);

        return scenery;
    }

    public find(area: AreaName): Land {
        assert(area.length > 0, 'the area name is empty');

        const land = this.lands.get(area);
        assert(land !== undefined, `the area ${area} is not loaded`);

        return land;
    }

    public has(area: AreaName): boolean {
        assert(area.length > 0, 'the area name is empty');

        return this.lands.has(area);
    }

    public async load(area: AreaName): Promise<void> {
        assert(area.length > 0, 'the area name is empty');

        if (this.lands.has(area)) return;

        const { RGBA8, SRGB8_ALPHA8 } = this.gpu.gl;
        const names = name_land(area);

        const [curtain, ground, ground_relief] = await Promise.all([
            this.fetch(names.curtain, SRGB8_ALPHA8),
            this.fetch(names.ground, SRGB8_ALPHA8),
            this.fetch(names.relief, RGBA8),
        ]);

        this.lands.set(area, { curtain, ground, ground_relief });
    }

    private async fetch(name: string, format: number): Promise<Flat> {
        assert(name.length > 0, 'the picture name is empty');
        assert(format !== 0, 'the texture format is zero');

        const flat = this.flats.get(name) ?? load_flat(this.gpu, this.supply, name, format);
        this.flats.set(name, flat);
        flat.catch(() => { this.flats.delete(name); });

        return flat;
    }
}

async function load_flat(
    gpu: Gpu,
    { loader, queue }: Supply,
    name: string,
    format: number,
): Promise<Flat> {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(loader !== null, 'the loader is null');
    assert(queue !== null, 'the queue is null');
    assert(name.length > 0, 'the picture name is empty');
    assert(format !== 0, 'the texture format is zero');

    const picture = await loader.take(name);
    const size: Pair = [picture.width, picture.height];
    const look = { levels: LEVELS, repeats: true, smooth: true };
    const image = gpu.create_texture(picture, format, look);

    await queue.add(() => {
        gpu.fill_texture(image, picture);
        picture.close();
    });

    return { image, size };
}
