import { assert } from '@/utils/assert';

export interface Clip {
    readonly buffer: AudioBuffer;
    readonly from: number;
    readonly lead: number;
    readonly long: number;
}

export interface ClipEntry {
    readonly from: number;
    readonly lead: number;
    readonly long: number;
    readonly marks?: readonly number[];
}

export interface ClipSource {
    readonly address: string;
    readonly table: Readonly<Record<string, ClipEntry>>;
}

export class Clips {
    private readonly buffer: AudioBuffer;
    private readonly table: ReadonlyMap<string, ClipEntry>;

    constructor(buffer: AudioBuffer, table: ReadonlyMap<string, ClipEntry>) {
        assert(buffer.duration > 0, 'the recording is empty');
        assert(table.size > 0, 'the recording has no clips');

        this.buffer = buffer;
        this.table = table;
    }

    public static async load(
        context: BaseAudioContext,
        { address, table }: ClipSource,
    ): Promise<Clips> {
        assert(context.sampleRate > 0, 'the sound has no speed');
        assert(address.length > 0, 'the recording has an address');
        assert(Object.keys(table).length > 0, 'the recording has no clips');

        const response = await fetch(address);

        if (!response.ok) throw new Error(`The sound at ${address} didn’t load.`);

        const buffer = await context.decodeAudioData(await response.arrayBuffer());

        return new Clips(buffer, new Map(Object.entries(table)));
    }

    public find(name: string): Clip | null {
        assert(name.length > 0, 'a clip has a name');

        const entry = this.table.get(name);

        if (!entry) return null;

        const { from, lead, long } = entry;
        assert(from + long < this.buffer.duration + 0.05, `the recording ends before ${name}`);

        return { buffer: this.buffer, from, lead, long };
    }
}
