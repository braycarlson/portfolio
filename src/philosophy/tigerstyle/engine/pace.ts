import { assert } from '@/assert';

const SLICE_MS = 4;

export function wait_for_frame(): Promise<number> {
    return new Promise((resolve) => { requestAnimationFrame(resolve); });
}

export class Pace {
    private began = 0;
    private last: Promise<unknown> = Promise.resolve();
    private worked = false;

    public run<Result>(work: () => Result): Promise<Result> {
        assert(typeof work === 'function', 'the work callback is not a function');

        const done = this.last.then(() => this.start(work));
        this.last = Promise.allSettled([done]);

        return done;
    }

    public take_work(): boolean {
        const { worked } = this;
        this.worked = false;

        return worked;
    }

    private async start<Result>(work: () => Result): Promise<Result> {
        assert(typeof work === 'function', 'the work callback is not a function');

        if (performance.now() - this.began > SLICE_MS) {
            await wait_for_frame();
            this.began = performance.now();
        }

        this.worked = true;

        return work();
    }
}
