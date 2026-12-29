import { assert } from '@/assert';
import { create_balls } from './bounds';
import { Pack, type PackedLists } from './pack';
import { create_tables, FIELD_WIDTH, type PaintSource } from './paint';
import type { BodySource, CastSource } from './cast';

export interface Parcel {
    readonly address: string;
    readonly arrays: PackedLists;
    readonly bones: number;
}

type Run = <Result>(work: () => Result) => Promise<Result>;

function read_body(pack: Pack): BodySource {
    assert(pack !== null, 'the pack is null');

    return {
        bones: new Uint8Array(pack.read('bone')),
        corners: new Uint16Array(pack.read('index')),
        corners_far: new Uint16Array(pack.read('index_far')),
        facings: pack.read('facing'),
        places: pack.read('place'),
        weights: pack.read('weight'),
    };
}

function read_strokes(pack: Pack): PaintSource {
    assert(pack !== null, 'the pack is null');

    return {
        bones: new Uint8Array(pack.read('line_bone')),
        far: new Uint8Array(pack.read('line_far')),
        lines: pack.read('line'),
        strips: new Uint32Array(pack.read('strip')),
        weights: pack.read('line_weight'),
    };
}

export function list_buffers(source: CastSource): readonly ArrayBuffer[] {
    assert(source.balls.length > 0, 'the list of balls is empty');

    const { balls, body, strokes, tables } = source;
    const lists = [body, strokes, tables].flatMap((part) => Object.values(part));
    const buffers = [balls, ...lists].map(({ buffer }) => buffer);
    assert(new Set(buffers).size === buffers.length, 'two lists share the same buffer');

    return buffers;
}

export async function unpack(parcel: Parcel, run: Run): Promise<CastSource> {
    assert(parcel.address.length > 0, 'the address of the cast is empty');
    assert(parcel.bones > 0, 'the number of bones is not positive');
    assert(typeof run === 'function', 'the run callback is not a function');

    const pack = await Pack.load(parcel.address, parcel.arrays);
    const body = await run(() => read_body(pack));
    const strokes = await run(() => read_strokes(pack));
    const tables = await run(() => create_tables(strokes));
    const painted = { ...strokes, places: strokes.lines, wide: FIELD_WIDTH };
    const balls = await run(() => create_balls(parcel.bones, [body, painted]));

    return { balls, body, strokes, tables };
}
