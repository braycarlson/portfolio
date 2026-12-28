import { assert } from '@/assert';
import { list_buffers, unpack } from './unpack';
import type { Answer, Question } from './unpacker';

async function answer({ parcel, ticket }: Question): Promise<void> {
    assert(parcel.address.length > 0, 'a cast is loaded from an address');
    assert(ticket >= 0, 'the questions are counted from zero');

    try {
        const source = await unpack(parcel, (work) => Promise.resolve(work()));
        reply({ problem: '', source, ticket }, list_buffers(source));
    } catch (error) {
        const problem = error instanceof Error ? error.message : String(error);
        reply({ problem, source: null, ticket }, []);
    }
}

function reply(message: Answer, transfer: readonly ArrayBuffer[]): void {
    assert(message.ticket >= 0, 'the questions are counted from zero');
    assert(new Set(transfer).size === transfer.length, 'a list is sent once');

    self.postMessage(message, { transfer: [...transfer] });
}

self.addEventListener('message', ({ data }: MessageEvent<Question>) => { void answer(data); });
