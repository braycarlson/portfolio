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
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(worker !== undefined, 'the worker is undefined');

        this.gpu = gpu;
        this.unpacker = new Unpacker(this.pace, worker);
    }

    public dispose(): void {
        this.unpacker.dispose();
    }

    public ink(name: string, size: InkSize, groups: readonly string[]): Ink {
        assert(name.length > 0, 'the ink name is empty');
        assert(size.strokes > 0, 'the number of strokes is not positive');
        assert(groups.length > 0, 'the list of groups is empty');

        const found = this.inks.get(name) ?? new Ink(this.gpu, size, groups);
        this.inks.set(name, found);

        return found;
    }

    public load(layout: unknown, address: string, copy = 0): Promise<Cast> {
        assert(typeof layout === 'object', 'the layout is not an object');
        assert(layout !== null, 'the layout is null');
        assert(address.length > 0, 'the address of the cast is empty');
        assert(copy >= 0, 'the copy index is negative');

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
        assert(layout.bones.length > 0, 'the list of bones is empty');
        assert(address.length > 0, 'the address of the cast is empty');

        const found = this.sources.get(address) ?? this.unpack(layout, address);
        this.sources.set(address, found);
        found.catch(() => { this.sources.delete(address); });
        const source = await found;

        return this.pace.run(() => new Cast(this.gpu, layout, source));
    }

    private unpack(layout: CastLayout, address: string): Promise<CastSource> {
        assert(layout.bones.length > 0, 'the list of bones is empty');
        assert(address.length > 0, 'the address of the cast is empty');

        return this.unpacker.unpack({
            address,
            arrays: layout.arrays,
            bones: layout.bones.length,
        });
    }
}
