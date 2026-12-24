import { assert } from '@/utils/assert';
import { Cast, type CastLayout, type CastSource } from './cast';
import { Ink, type InkSize } from './ink';
import { create_facings, type BodySource } from './mesh';
import { Pack } from './pack';
import { Pace } from './pace';
import { create_tables, type PaintSource } from './paint';
import type { Gpu } from './gpu';

export class Library {
    private readonly casts = new Map<string, Promise<Cast>>();
    private readonly gpu: Gpu;
    private readonly inks = new Map<string, Ink>();
    private readonly pace = new Pace();
    private readonly sources = new Map<string, Promise<CastSource>>();

    constructor(gpu: Gpu) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');

        this.gpu = gpu;
    }

    public ink(name: string, size: InkSize, groups: readonly string[]): Ink {
        assert(name.length > 0, 'ink has a name');
        assert(size.strokes > 0, 'there is no ink');
        assert(groups.length > 0, 'ink has at least one group');

        const found = this.inks.get(name) ?? new Ink(this.gpu, size, groups);
        this.inks.set(name, found);

        return found;
    }

    public load(layout: unknown, address: string, copy = 0): Promise<Cast> {
        assert(typeof layout === 'object', 'a cast has a layout');
        assert(address.length > 0, 'a cast is loaded from an address');
        assert(copy >= 0, 'the copies are counted from zero');

        const name = `${address} ${copy}`;
        const found = this.casts.get(name) ?? this.open(layout as CastLayout, address);
        this.casts.set(name, found);
        found.catch(() => { this.casts.delete(name); });

        return found;
    }

    private async open(layout: CastLayout, address: string): Promise<Cast> {
        assert(layout.bones.length > 0, 'a cast has at least one bone');
        assert(address.length > 0, 'a cast is loaded from an address');

        const found = this.sources.get(address) ?? this.unpack(layout, address);
        this.sources.set(address, found);
        found.catch(() => { this.sources.delete(address); });
        const source = await found;

        return this.pace.run(() => new Cast(this.gpu, layout, source));
    }

    private async unpack(layout: CastLayout, address: string): Promise<CastSource> {
        assert(layout.bones.length > 0, 'a cast has at least one bone');
        assert(address.length > 0, 'a cast is loaded from an address');

        const { pace } = this;
        const pack = await Pack.load(address, layout.arrays);
        const body = await pace.run(() => read_body(pack));
        const strokes = await pace.run(() => read_strokes(pack));
        const tables = await pace.run(() => create_tables(strokes));
        const frames = layout.loop ? await pace.run(() => pack.read('frames')) : null;

        return { body, frames, strokes, tables };
    }
}

function read_body(pack: Pack): BodySource {
    assert(pack !== null, 'the cast is empty');

    const corners = new Uint32Array(pack.read('index'));
    const places = pack.read('place');

    return {
        bones: new Uint8Array(pack.read('bone')),
        corners,
        facings: create_facings(places, corners),
        places,
        weights: pack.read('weight'),
    };
}

function read_strokes(pack: Pack): PaintSource {
    assert(pack !== null, 'the cast is empty');

    return {
        bones: new Uint8Array(pack.read('line_bone')),
        lines: pack.read('line'),
        strips: new Uint32Array(pack.read('strip')),
        weights: pack.read('line_weight'),
    };
}
