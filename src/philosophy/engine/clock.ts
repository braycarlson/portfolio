import { assert } from '@/assert';
import { at } from './vector';

const ERROR_MAX = 2;
const ERROR_SHARE_MAX = 0.3;
const GAPS_KEPT = 9;
const INTERVAL_MIN = 2;
const PHASE_GAIN = 0.1;
const RATE_SHARE_MAX = 0.2;
const REFRESHES_KEPT = 240;

function find_middle(gaps: readonly number[]): number {
    assert(gaps.length > 0, 'the list of frame gaps is empty');

    const sorted = [...gaps].sort((left, right) => left - right);

    return at(sorted, Math.floor(sorted.length / 2));
}

export class FrameClock {
    private even: number;
    private gaps: readonly number[] = [];
    private interval = 0;
    private last: number;
    private refreshes = 0;

    constructor(now: number) {
        assert(Number.isFinite(now), 'the start time is not finite');

        this.even = now;
        this.last = now;
    }

    private measure(gap: number): void {
        assert(gap >= 0, 'the frame gap is negative');

        this.gaps = [...this.gaps, gap].slice(-GAPS_KEPT);
        const middle = find_middle(this.gaps);

        if (Math.abs(this.interval - middle) <= RATE_SHARE_MAX * middle) return;

        this.interval = middle;
        this.refreshes = 0;
    }

    public advance(now: number): number {
        assert(Number.isFinite(now), 'the current time is not finite');

        const gap = Math.max(0, now - this.last);
        const since = Math.max(0, now - this.even);
        this.last = now;

        this.measure(gap);

        const { interval } = this;
        const count = Math.max(1, Math.round(since / Math.max(interval, INTERVAL_MIN)));
        const error = since - count * interval;
        const close = Math.abs(error) <= Math.min(ERROR_MAX, ERROR_SHARE_MAX * interval);
        const steady = interval >= INTERVAL_MIN ? close : false;
        const elapsed = steady ? count * interval + PHASE_GAIN * error : since;
        assert(elapsed >= 0, 'the elapsed time is negative');
        this.even += elapsed;

        if (steady) {
            this.refreshes = Math.min(REFRESHES_KEPT, this.refreshes + count);
            this.interval += (gap - count * interval) / this.refreshes;
        }

        return elapsed;
    }
}
