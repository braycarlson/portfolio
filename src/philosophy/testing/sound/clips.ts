import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';

const SLACK = 0.05;

export interface Clip {
    readonly buffer: AudioBuffer;
    readonly from: number;
    readonly long: number;
}

export interface ClipEntry {
    readonly from: number;
    readonly long: number;
    readonly reel: number;
}

export interface ClipSource {
    readonly address: string;
    readonly ends: readonly number[];
    readonly table: Readonly<Record<string, ClipEntry>>;
}

export class Clips {
    private readonly families: ReadonlyMap<string, readonly Clip[]>;

    constructor(reels: readonly AudioBuffer[], table: ClipSource['table']) {
        assert(reels.every(({ duration }) => duration > 0), 'the recording is empty');
        assert(Object.keys(table).length > 0, 'the recording has no clips');

        const families = new Map<string, readonly Clip[]>();

        for (const [name, { from, long, reel }] of Object.entries(table)) {
            const buffer = at(reels, reel);
            assert(from + long < buffer.duration + SLACK, `the recording ends before ${name}`);

            const family = find_family(name);
            families.set(family, [...families.get(family) ?? [], { buffer, from, long }]);
        }

        this.families = families;
    }

    public static async load(
        context: BaseAudioContext,
        { address, ends, table }: ClipSource,
    ): Promise<Clips> {
        assert(context.sampleRate > 0, 'the sound has no speed');
        assert(address.length > 0, 'the recording has an address');
        assert(ends.length > 0, 'the recording has no reels');
        assert(Object.keys(table).length > 0, 'the recording has no clips');

        const response = await fetch(address);

        if (!response.ok) throw new Error(`The sound at ${address} didn’t load.`);

        const bytes = await response.arrayBuffer();
        assert(bytes.byteLength === at(ends, ends.length - 1), 'the reels are of another file');

        const reels: AudioBuffer[] = [];

        for (const [index, end] of ends.entries()) {
            const reel = bytes.slice(ends[index - 1] ?? 0, end);
            reels.push(await context.decodeAudioData(reel));
        }

        return new Clips(reels, table);
    }

    public find(name: string): readonly Clip[] {
        assert(name.length > 0, 'a sound has a name');
        assert(this.families.size > 0, 'the recording has no clips');

        return this.families.get(name) ?? [];
    }
}

export function find_family(name: string): string {
    assert(name.length > 0, 'a clip has a name');

    const cut = name.lastIndexOf('-');
    const numbered = cut > 0 && Number.isInteger(Number(name.slice(cut + 1)));
    const family = numbered ? name.slice(0, cut) : name;
    assert(family.length > 0, `${name} is only a number`);

    return family;
}
