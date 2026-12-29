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
        assert(reels.every(({ duration }) => duration > 0), 'a reel duration is not positive');
        assert(Object.keys(table).length > 0, 'the recording has no clips');

        const families = new Map<string, readonly Clip[]>();

        for (const [name, { from, long, reel }] of Object.entries(table)) {
            const buffer = at(reels, reel);
            assert(from + long < buffer.duration + SLACK, `the clip ${name} exceeds its reel`);

            const family = find_family(name);
            families.set(family, [...families.get(family) ?? [], { buffer, from, long }]);
        }

        this.families = families;
    }

    public static async load(
        context: BaseAudioContext,
        { address, ends, table }: ClipSource,
    ): Promise<Clips> {
        assert(context.sampleRate > 0, 'the sample rate is not positive');
        assert(address.length > 0, 'the address of the recording is empty');
        assert(ends.length > 0, 'the recording has no reels');
        assert(Object.keys(table).length > 0, 'the recording has no clips');

        const response = await fetch(address);

        if (!response.ok) throw new Error(`The sound at ${address} did not load.`);

        const bytes = await response.arrayBuffer();
        assert(bytes.byteLength === at(ends, ends.length - 1), 'the file size is incorrect');

        const reels: AudioBuffer[] = [];

        for (const [index, end] of ends.entries()) {
            const reel = bytes.slice(ends[index - 1] ?? 0, end);
            reels.push(await context.decodeAudioData(reel));
        }

        return new Clips(reels, table);
    }

    public find(name: string): readonly Clip[] {
        assert(name.length > 0, 'the sound name is empty');
        assert(this.families.size > 0, 'the recording has no clips');

        return this.families.get(name) ?? [];
    }
}

export function find_family(name: string): string {
    assert(name.length > 0, 'the clip name is empty');

    const cut = name.lastIndexOf('-');
    const numbered = cut > 0 && Number.isInteger(Number(name.slice(cut + 1)));
    const family = numbered ? name.slice(0, cut) : name;
    assert(family.length > 0, `the family name of ${name} is empty`);

    return family;
}
