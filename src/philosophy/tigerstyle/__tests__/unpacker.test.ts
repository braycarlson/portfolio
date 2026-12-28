import { afterEach, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { list_buffers, unpack, type Parcel } from '../engine/unpack';
import { Unpacker, type Answer, type Question } from '../engine/unpacker';
import { open_files } from './fakes';
import type { CastLayout, CastSource } from '../engine/cast';
import type { Pace } from '../engine/pace';
import address_car from '../scenes/make-the-roads-bigger/car.bin?url';
import layout_car from '../scenes/make-the-roads-bigger/car.json';
import address_deck from '../scenes/zero-copy/deck.bin?url';
import layout_deck from '../scenes/zero-copy/deck.json';
import address from '../scenes/zero-copy/pair.bin?url';
import layout from '../scenes/zero-copy/pair.json';

const PARCEL = create_parcel(address, layout);

const PARCELS = Object.freeze([
    create_parcel(address_car, layout_car),
    create_parcel(address_deck, layout_deck),
    PARCEL,
]);

const PACE = Object.freeze({ run }) as unknown as Pace;

type Model = Pick<CastLayout, 'arrays' | 'bones'>;

class FakeWorker extends EventTarget {
    public readonly asked: Question[] = [];
    public ended = false;

    public async answer(question: Question): Promise<void> {
        assert(!this.ended, 'the worker was sent home');
        assert(this.asked.includes(question), 'nobody asked for this cast');

        const source = await unpack(question.parcel, run);
        const data: Answer = { problem: '', source, ticket: question.ticket };
        this.tell(structuredClone(data, { transfer: [...list_buffers(source)] }));

        expect(list_lists(source).every(({ length }) => length === 0)).toBe(true);
    }

    public break(): void {
        this.dispatchEvent(new Event('error'));
    }

    public hear(question: Question): void {
        assert(question.ticket >= 0, 'the questions are counted from zero');

        this.asked.push(structuredClone(question));
    }

    public tell(data: Answer): void {
        assert(data.ticket >= 0, 'the questions are counted from zero');

        this.dispatchEvent(new MessageEvent('message', { data }));
    }

    public terminate(): void {
        this.ended = true;
    }
}

function create_parcel(from: string, { arrays, bones }: Model): Parcel {
    assert(bones.length > 0, 'a cast has at least one bone');
    assert(from.length > 0, 'a cast is loaded from an address');
    assert(Object.keys(arrays).length > 0, 'a cast is made of lists');

    return Object.freeze({ address: from, arrays, bones: bones.length, loops: false });
}

function list_lists(source: CastSource): readonly ArrayLike<number>[] {
    assert(source.balls !== null, 'a cast has bones');

    const { balls, body, frames, strokes, tables } = source;

    const parts = [body, strokes, tables].flatMap((part) => (
        Object.values(part) as ArrayLike<number>[]
    ));

    return [balls, ...parts, ...frames ? [frames] : []];
}

function open(): readonly [Unpacker, FakeWorker] {
    open_files();

    const worker = new FakeWorker();
    const devices = Object.assign(worker, { 'postMessage': worker.hear.bind(worker) });

    return [new Unpacker(PACE, devices as unknown as Worker), worker];
}

function run<Result>(work: () => Result): Promise<Result> {
    assert(typeof work === 'function', 'there is nothing to do');

    return Promise.resolve(work());
}

afterEach(() => { mock.restore(); });

describe('a cast that is unpacked by a worker', () => {
    test('is the same as one that is unpacked by the page', async () => {
        const [unpacker, worker] = open();
        const asked = unpacker.unpack(PARCEL);
        await worker.answer(at(worker.asked, 0));
        const [found, wanted] = [await asked, await unpack(PARCEL, run)];

        expect(found).toEqual(wanted);
        expect(list_lists(found).every(({ length }) => length > 0)).toBe(true);
    });

    test('reaches the one who asked for it, in any order', async () => {
        const [unpacker, worker] = open();
        const asked = PARCELS.map((parcel) => unpacker.unpack(parcel));

        for (const question of worker.asked.toReversed()) await worker.answer(question);

        const found = await Promise.all(asked);
        const wanted = await Promise.all(PARCELS.map((parcel) => unpack(parcel, run)));
        const sizes = new Set(wanted.map(({ balls }) => balls.length));

        expect(found).toEqual(wanted);
        expect(sizes.size).toBe(PARCELS.length);
    });

    test('is unpacked by the page when the worker breaks', async () => {
        const [unpacker, worker] = open();
        const waiting = unpacker.unpack(PARCEL);
        worker.break();
        const later = unpacker.unpack(PARCEL);
        const wanted = await unpack(PARCEL, run);
        const found = await Promise.all([waiting, later]);

        expect(worker.asked).toHaveLength(1);
        expect(worker.ended).toBe(true);
        expect(found).toEqual([wanted, wanted]);
    });

    test('fails with its own reason and can be asked for again', async () => {
        const [unpacker, worker] = open();
        const failed = unpacker.unpack(PARCEL);
        const problem = 'Part of the picture did not load: 404.';
        worker.tell({ problem, source: null, ticket: 0 });

        await expect(failed).rejects.toThrow(problem);

        const again = unpacker.unpack(PARCEL);
        await worker.answer(at(worker.asked, 1));
        const [found, wanted] = [await again, await unpack(PARCEL, run)];

        expect(found).toEqual(wanted);
    });
});
