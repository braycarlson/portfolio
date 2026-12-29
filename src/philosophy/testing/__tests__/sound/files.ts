import { spyOn } from 'bun:test';
import { readFileSync } from 'node:fs';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { ClipSource } from '../../sound/clips';
import { LIBRARY } from '../../sound/library';

const DURATION: readonly number[] = Object.freeze([0x44, 0x89, 0x88]);
const HEADER = 512;
const MILLISECONDS = 1000;

export const PACKS: Readonly<Record<string, ClipSource>> = Object.freeze({
    effects: LIBRARY.effects,
    ...LIBRARY.places,
});

const FILES: ReadonlyMap<string, Uint8Array<ArrayBuffer>> = new Map(
    Object.values(PACKS).map(({ address }) => [address, new Uint8Array(readFileSync(address))]),
);

export const REELS: readonly Reel[] = Object.freeze(Object.entries(PACKS).flatMap(list_reels));

interface Found {
    readonly name: string;
    readonly pack: string;
}

export interface Reel {
    readonly bytes: Uint8Array;
    readonly index: number;
    readonly long: number;
    readonly pack: string;
}

export function find_clip({ index, pack }: Reel, from: number): Found {
    assert(pack in PACKS, 'the pack does not exist');
    assert(index >= 0, 'the reel index is negative');
    assert(from >= 0, 'the start offset is negative');

    const found = Object.entries(PACKS[pack]?.table ?? {}).find(([, clip]) => (
        clip.reel === index && from >= clip.from - 1e-6 && from < clip.from + clip.long
    ));

    assert(found !== undefined, `there is no clip in ${pack} on reel ${index} at ${from}`);

    return { name: found[0], pack };
}

export function find_reel(bytes: ArrayBuffer): Reel {
    assert(bytes.byteLength > 0, 'the audio data is empty');

    const asked = Buffer.from(bytes);
    const same = REELS.filter((reel) => asked.equals(reel.bytes));
    assert(same.length === 1, 'the bytes do not match exactly 1 reel');

    return at(same, 0);
}

function list_reels([pack, { address, ends }]: [string, ClipSource]): readonly Reel[] {
    assert(pack.length > 0, 'the pack name is empty');
    assert(address.length > 0, 'the address of the recording is empty');
    assert(ends.length > 0, 'the pack has no reels');

    const file = FILES.get(address);
    assert(file !== undefined, 'the file is missing');

    return ends.map((end, index) => {
        const bytes = file.slice(ends[index - 1] ?? 0, end);

        return { bytes, index, long: read_seconds(bytes.buffer), pack };
    });
}

export function open_files(missing: ReadonlySet<string> = new Set()): void {
    assert(missing !== null, 'the set of missing files is null');
    assert(REELS.length > 1, 'there are fewer than 2 reels');

    spyOn(globalThis, 'fetch').mockImplementation(((address: string) => {
        const lost = [...missing].some((name) => address.endsWith(`${name}.webm`));

        return Promise.resolve(lost
            ? new Response(null, { status: 404 })
            : new Response(FILES.get(address)));
    }) as typeof fetch);
}

function read_seconds(bytes: ArrayBuffer): number {
    assert(bytes.byteLength > HEADER, 'the data is not longer than the header');

    const header = new Uint8Array(bytes, 0, HEADER);
    const start = header.findIndex((_, index) => (
        DURATION.every((byte, offset) => header[index + offset] === byte)
    ));

    assert(start > 0, 'the header has no duration');

    const seconds = new DataView(bytes).getFloat64(start + DURATION.length) / MILLISECONDS;
    assert(seconds > 1, 'the recording is not longer than 1 second');

    return seconds;
}
