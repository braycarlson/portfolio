import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';

const PLANE_BITS = 8;

export interface PackedList {
    readonly bytes: number;
    readonly rows: number;
    readonly scales: readonly number[];
    readonly width: number;
}

export type PackedLists = Readonly<Record<string, PackedList>>;

export class Pack {
    private readonly bytes: Uint8Array;
    private readonly firsts: ReadonlyMap<string, number>;
    private readonly lists: PackedLists;

    constructor(bytes: Uint8Array, lists: PackedLists) {
        assert(bytes.length > 0, 'the file is empty');
        assert(Object.keys(lists).length > 0, 'the file has no lists');

        const firsts = new Map<string, number>();
        let first = 0;

        for (const [name, list] of Object.entries(lists)) {
            firsts.set(name, first);
            first += list.bytes * list.rows * list.width;
        }

        assert(first === bytes.length, 'the length of the file does not match its lists');

        this.bytes = bytes;
        this.firsts = firsts;
        this.lists = lists;
    }

    public static async load(address: string, lists: PackedLists): Promise<Pack> {
        assert(address.length > 0, 'the address of the file is empty');
        assert(Object.keys(lists).length > 0, 'the file has no lists');

        const { body, ok, status } = await fetch(address);

        if (!ok) throw new Error(`Part of the picture did not load: ${status}.`);

        if (!body) throw new Error('The response for a part of the picture was empty.');

        const opened = body.pipeThrough(new DecompressionStream('gzip'));

        return new Pack(new Uint8Array(await new Response(opened).arrayBuffer()), lists);
    }

    public read(name: string): Float32Array {
        assert(name.length > 0, 'the list name is empty');

        const first = this.firsts.get(name);
        const list = this.lists[name];
        assert(first !== undefined, `the file has no list called ${name}`);
        assert(list !== undefined, `the file has no list called ${name}`);

        const { bytes, rows, scales, width } = list;
        const packed = this.bytes;
        const values = new Float32Array(rows * width);

        for (let column = 0; column < width; column += 1) {
            const scale = at(scales, column % scales.length);
            let whole = 0;

            for (let row = 0; row < rows; row += 1) {
                let folded = 0;

                for (let plane = 0; plane < bytes; plane += 1) {
                    const place = first + (plane * width + column) * rows + row;
                    folded |= (packed[place] ?? 0) << plane * PLANE_BITS;
                }

                whole += folded >>> 1 ^ -(folded & 1);
                values[row * width + column] = whole / scale;
            }
        }

        return values;
    }
}
