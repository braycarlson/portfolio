import { assert } from '@/assert';
import type { ClockName, Moment } from './cue';
import type { Pulse } from './pulse';

export interface Delay {
    readonly late: number;
    readonly pace: number;
}

interface Start {
    readonly from: number;
    readonly late: number;
}

const EDGE = 0.04;
const FRESH = 0.1;
const LATE_MOST = 0.12;
const ON_TIME: Start = Object.freeze({ from: 0, late: 0 });
const PACE = 0.004;

export class Delays {
    private page = ON_TIME;
    private step = ON_TIME;

    public begin({ since, started }: Moment, { heard, now }: Pulse): void {
        assert(since >= 0, 'the elapsed time is negative');
        assert(started >= since, 'the scene time is less than the step time');
        assert(now >= heard, 'the current time is before the sound');

        const start = { from: now, late: Math.min(now - heard + EDGE, LATE_MOST) };
        this.page = started < FRESH ? start : this.page;
        this.step = since < FRESH ? start : ON_TIME;
    }

    public read(clock: ClockName, now: number): Delay {
        assert(clock.length > 0, 'the clock name is empty');
        assert(now >= 0, 'the audio time is negative');

        const { from, late } = ['clock', 'since'].includes(clock) ? this.step : this.page;
        const left = Math.max(0, late - Math.max(0, now - from) * PACE);
        assert(left <= LATE_MOST, 'the remaining delay exceeds the maximum delay');

        return { late: left, pace: left > 0 ? PACE : 0 };
    }
}
