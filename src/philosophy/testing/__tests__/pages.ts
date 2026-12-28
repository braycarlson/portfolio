import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { SHEETS, type SheetName } from '../engine/sheets';
import { LAYERS, name_strip, STRIPS } from '../engine/strips';

const ALPHA = 3;
const BLUE = 2;
const FOLDER = path.join(import.meta.dir, '../sheets');
const HEADER_LONG = 13;
const KINDS: Readonly<Record<number, number>> = Object.freeze({ 2: 3, 6: 4 });
const LAYER = 1024;
const SIGNATURE_LONG = 8;

export interface Page {
    readonly shares: Uint8Array;
    readonly tall: number;
    readonly wide: number;
}

export type Pages = Readonly<Record<string, readonly Page[]>>;

interface Chunk {
    readonly bytes: Uint8Array;
    readonly kind: string;
}

export function is_drawn(pages: Pages, sheet: SheetName, frame: number, spot: Pair): boolean {
    assert(sheet in pages, 'this sheet was not read');
    assert(frame >= 0, 'the drawings are counted from zero');
    assert(spot.every(Number.isInteger), 'a pixel has whole numbers');

    const { cell: [x, y, wide, tall], page } = at(SHEETS[sheet].frames, frame);
    const [column, row] = spot;

    if (column < 0) return false;
    if (column >= wide) return false;
    if (row < 0) return false;
    if (row >= tall) return false;

    const drawing = at(at([pages[sheet]], 0) ?? [], page);
    assert(x + wide <= drawing.wide, 'the drawing lies outside of its page');

    return at(drawing.shares, (y + row) * drawing.wide + x + column) > 0;
}

export async function read_glow(sheet: SheetName): Promise<readonly Page[]> {
    assert(sheet in SHEETS, 'there is no such sheet');

    const layers = await read_layers([sheet], 'relief');
    assert(layers.some(({ shares }) => shares.some((share) => share > 0)), 'nothing glows');

    return layers;
}

export async function read_page(address: string, channel: number): Promise<Page> {
    assert(address.endsWith('.webp'), 'the page is of another kind');
    assert(channel >= 0, 'the channels are counted from zero');
    assert(path.isAbsolute(address), 'the page has no place');

    const image = new Bun.Image(await Bun.file(address).bytes());
    const chunks = cut_chunks(await image.png().bytes());
    const header = at(chunks, 0).bytes;
    assert(header.length === HEADER_LONG, 'the picture has no header');
    assert(at(header, 8) === 8, 'a channel takes one byte');
    assert(at(header, 12) === 0, 'the lines are in another order');

    const channels = KINDS[at(header, 9)] ?? 0;
    assert(channel < channels, 'the picture has no such channel');

    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    const [wide, tall] = [view.getUint32(0), view.getUint32(4)];
    const data = chunks.filter(({ kind }) => kind === 'IDAT').map(({ bytes }) => bytes);

    const raw = inflateSync(Buffer.concat(data));

    return { shares: unfold(raw, [wide, tall], [channel, channels]), tall, wide };
}

export async function read_pages(sheets: readonly SheetName[]): Promise<Pages> {
    assert(sheets.length > 0, 'there is nothing to read');
    assert(new Set(sheets).size === sheets.length, 'a sheet is read twice');

    const layers = await read_layers(sheets, 'color');

    return Object.freeze(Object.fromEntries(sheets.map((sheet) => [sheet, layers])));
}

function cut_chunks(bytes: Uint8Array): Chunk[] {
    assert(bytes.length > SIGNATURE_LONG, 'the picture is empty');
    assert(bytes.byteOffset >= 0, 'the picture has no memory');

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const chunks: Chunk[] = [];
    let start = SIGNATURE_LONG;

    while (start < bytes.length) {
        const long = view.getUint32(start);
        const kind = String.fromCharCode(...bytes.subarray(start + 4, start + 8));
        chunks.push({ bytes: bytes.subarray(start + 8, start + 8 + long), kind });
        start += long + 12;
    }

    return chunks;
}

function find_nearest(left: number, up: number, corner: number): number {
    assert(Math.min(left, up, corner) >= 0, 'nothing is lighter than clear');
    assert(Math.max(left, up, corner) <= 255, 'a channel takes one byte');

    const whole = left + up - corner;
    const aside = Math.abs(whole - left);
    const above = Math.abs(whole - up);
    const across = Math.abs(whole - corner);

    if (aside <= Math.min(above, across)) return left;

    return above <= across ? up : corner;
}

function guess(kind: number, [left, up, corner]: readonly [number, number, number]): number {
    assert(kind >= 0, 'the lines are filtered in one of five ways');
    assert(kind <= 4, 'nobody knows this filter');
    assert(Math.min(left, up, corner) >= 0, 'nothing is lighter than clear');

    const middle = Math.floor((left + up) / 2);
    const near = at([0, left, up, middle, find_nearest(left, up, corner)], kind);
    assert(near <= 255, 'a channel takes one byte');

    return near;
}

async function read_layers(
    sheets: readonly SheetName[],
    kind: 'color' | 'relief',
): Promise<readonly Page[]> {
    assert(sheets.length > 0, 'there is nothing to read');
    assert(LAYERS > 0, 'the strips lie nowhere');

    const by = kind === 'color' ? 1 : 2;
    const wide = LAYER / by;
    const frames = sheets.flatMap((sheet) => SHEETS[sheet].frames);
    const strips = new Set(frames.map(({ strip }) => strip));

    const layers = Array.from({ length: LAYERS }, (): Page => (
        { shares: new Uint8Array(wide * wide), tall: wide, wide }
    ));

    await Promise.all([...strips].map(async (strip) => {
        const { layer, tall, top } = at(STRIPS, strip);
        const address = path.join(FOLDER, `${name_strip(strip)[kind]}.webp`);
        const drawn = await read_page(address, kind === 'color' ? ALPHA : BLUE);
        assert(drawn.wide === wide, 'the strip is not as wide as its page');
        assert(drawn.tall * by === tall, 'the strip is not as tall as it says');

        at(layers, layer).shares.set(drawn.shares, top / by * wide);
    }));

    return layers;
}

function unfold(raw: Uint8Array, [wide, tall]: Pair, [channel, channels]: Pair): Uint8Array {
    assert(wide > 0, 'the picture has no width');
    assert(tall > 0, 'the picture has no height');
    assert(channel < channels, 'the picture has no such channel');

    const line = wide * channels + 1;
    assert(raw.length === line * tall, 'some of the lines are missing');

    const shares = new Uint8Array(wide * tall);

    for (let spot = 0; spot < shares.length; spot += 1) {
        const [x, y] = [spot % wide, Math.floor(spot / wide)];
        const left = x > 0 ? at(shares, spot - 1) : 0;
        const up = y > 0 ? at(shares, spot - wide) : 0;
        const corner = x > 0 && y > 0 ? at(shares, spot - wide - 1) : 0;
        const value = at(raw, y * line + x * channels + channel + 1);
        shares[spot] = value + guess(at(raw, y * line), [left, up, corner]);
    }

    return shares;
}
