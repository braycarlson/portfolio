import { assert } from '@/assert';
import { Pace } from './pace';
import { unpack, type Parcel } from './unpack';
import type { CastSource } from './cast';

export interface Answer {
    readonly problem: string;
    readonly source: CastSource | null;
    readonly ticket: number;
}

export interface Question {
    readonly parcel: Parcel;
    readonly ticket: number;
}

interface Waiter {
    readonly parcel: Parcel;
    readonly reject: (error: Error) => void;
    readonly resolve: (source: CastSource | Promise<CastSource>) => void;
}

export function create_worker(): Worker {
    return new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
}

export class Unpacker {
    private readonly pace: Pace;
    private readonly waiters = new Map<number, Waiter>();
    private asked = 0;
    private worker: Worker | null;

    constructor(pace: Pace, worker: Worker | null) {
        assert(pace !== null, 'unpacking has no pace');
        assert(worker !== undefined, 'there is a worker or there is none');

        this.pace = pace;
        this.worker = worker;

        for (const kind of ['error', 'messageerror']) {
            worker?.addEventListener(kind, () => { this.give_up(); });
        }

        worker?.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
            this.receive(data);
        });
    }

    public dispose(): void {
        this.worker?.terminate();
        this.waiters.clear();
    }

    public unpack(parcel: Parcel): Promise<CastSource> {
        assert(parcel.address.length > 0, 'a cast is loaded from an address');
        assert(parcel.bones > 0, 'a cast has at least one bone');

        const { worker } = this;

        if (!worker) return unpack(parcel, (work) => this.pace.run(work));

        const ticket = this.asked;
        this.asked += 1;

        return new Promise((resolve, reject) => {
            this.waiters.set(ticket, { parcel, reject, resolve });
            worker.postMessage({ parcel, ticket } satisfies Question);
        });
    }

    private give_up(): void {
        const waiters = [...this.waiters.values()];
        this.dispose();
        this.worker = null;

        for (const { parcel, resolve } of waiters) resolve(this.unpack(parcel));
    }

    private receive({ problem, source, ticket }: Answer): void {
        assert(ticket < this.asked, 'nobody asked for this cast');
        assert(source !== null || problem.length > 0, 'the cast is missing without a reason');

        const waiter = this.waiters.get(ticket);
        this.waiters.delete(ticket);

        if (source) {
            waiter?.resolve(source);
        } else {
            waiter?.reject(new Error(problem));
        }
    }
}
