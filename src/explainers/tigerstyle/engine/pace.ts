import { assert } from '@/utils/assert';

const SLICE_MS = 4;

export function wait_for_frame(): Promise<number> {
    return new Promise((resolve) => { requestAnimationFrame(resolve); });
}

export class Pace {
    private began = 0;
    private last: Promise<unknown> = Promise.resolve();

    public run<Result>(work: () => Result): Promise<Result> {
        assert(typeof work === 'function', 'there is nothing to do');

        const done = this.last.then(() => this.start(work));
        this.last = Promise.allSettled([done]);

        return done;
    }

    private async start<Result>(work: () => Result): Promise<Result> {
        assert(typeof work === 'function', 'there is nothing to do');

        if (performance.now() - this.began > SLICE_MS) {
            await wait_for_frame();
            this.began = performance.now();
        }

        return work();
    }
}
