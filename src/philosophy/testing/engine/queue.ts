import { assert } from '@/assert';

const BUDGET_MS = 4;
const BUDGET_RUSH_MS = 10;
const JOBS_MAX = 4096;

export type Job = () => void;

export interface Rhythm {
    readonly read_clock: () => number;
    readonly wait_for_frame: () => Promise<unknown>;
    readonly wait_for_turn: () => Promise<unknown>;
}

export class Queue {
    public rushes = true;
    private busy = false;
    private readonly jobs: Job[] = [];
    private readonly rhythm: Rhythm;
    private worked = false;

    constructor(rhythm: Rhythm) {
        assert(typeof rhythm.read_clock === 'function', 'the clock callback is not a function');
        assert(typeof rhythm.wait_for_frame === 'function', 'the frame callback is not a function');

        this.rhythm = rhythm;
    }

    public async add<Made>(job: () => Made): Promise<Made> {
        assert(typeof job === 'function', 'the job is not a function');
        assert(this.jobs.length < JOBS_MAX, 'the number of jobs is not less than the maximum');

        const made = new Promise<Made>((resolve, reject) => {
            this.jobs.push(() => {
                try {
                    resolve(job());
                } catch (error) {
                    reject(error as Error);
                }
            });
        });

        if (!this.busy) void this.run();

        return made;
    }

    public take_work(): boolean {
        const { worked } = this;
        this.worked = false;

        return worked;
    }

    private async run(): Promise<void> {
        assert(!this.busy, 'the queue is already running');
        assert(this.jobs.length > 0, 'the list of jobs is empty');

        const { rhythm } = this;
        this.busy = true;

        for (let turn = 0; turn < JOBS_MAX; turn += 1) {
            await (this.rushes ? rhythm.wait_for_turn() : rhythm.wait_for_frame());
            this.work();

            if (this.jobs.length === 0) break;
        }

        this.busy = false;
        assert(this.jobs.length === 0, 'the list of jobs is not empty');
    }

    private work(): void {
        assert(this.jobs.length > 0, 'the list of jobs is empty');

        const { rhythm } = this;
        const until = rhythm.read_clock() + (this.rushes ? BUDGET_RUSH_MS : BUDGET_MS);
        assert(Number.isFinite(until), 'the deadline is not finite');

        this.worked = true;

        for (let done = 0; done < JOBS_MAX; done += 1) {
            this.jobs.shift()?.();

            if (this.jobs.length === 0) break;
            if (rhythm.read_clock() >= until) break;
        }
    }
}
