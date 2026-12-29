import { assert } from '@/assert';
import { Cast, type CastLayout, type CastSource } from './cast';
import { Ink, type InkSize } from './ink';
import { Pace } from './pace';
import { Unpacker } from './unpacker';
import type { Gpu } from './gpu';

export class Library {
    private readonly casts = new Map<string, Promise<Cast>>();
    private readonly gpu: Gpu;
    private readonly inks = new Map<string, Ink>();
    private readonly pace = new Pace();
    private readonly sources = new Map<string, Promise<CastSource>>();
    private readonly unpacker: Unpacker;

    constructor(gpu: Gpu, worker: Worker | null) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(worker !== undefined, 'there is a worker or there is none');

        this.gpu = gpu;
        this.unpacker = new Unpacker(this.pace, worker);
    }

    public dispose(): void {
        this.unpacker.dispose();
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

    public take_work(): boolean {
        return this.pace.take_work();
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

    private unpack(layout: CastLayout, address: string): Promise<CastSource> {
        assert(layout.bones.length > 0, 'a cast has at least one bone');
        assert(address.length > 0, 'a cast is loaded from an address');

        return this.unpacker.unpack({
            address,
            arrays: layout.arrays,
            bones: layout.bones.length,
        });
    }
}
