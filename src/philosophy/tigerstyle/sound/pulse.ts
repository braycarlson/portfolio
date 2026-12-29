import { assert } from '@/assert';

export interface Pulse {
    readonly heard: number;
    readonly now: number;
}

export interface PulseSource {
    readonly baseLatency?: number;
    readonly currentTime: number;
    readonly outputLatency?: number;
}

const APART_MOST = 0.1;
const LATENCY_MOST = 0.6;
const SETTLE = 0.06;
const STANDS_LEAST = 0.25;

export class PulseReader {
    private apart = NaN;
    private latency = NaN;
    private moved = NaN;
    private time = NaN;

    public read(source: PulseSource, stamp: number): Pulse | null {
        assert(source.currentTime >= 0, 'the audio time is negative');
        assert(Number.isFinite(stamp), 'the timestamp is not finite');

        const page = stamp / 1000;
        const time = source.currentTime;
        this.moved = time === this.time ? this.moved : page;
        this.time = time;

        if (page - this.moved > STANDS_LEAST) return null;

        const heavy = source.outputLatency || source.baseLatency || 0;
        this.apart = settle(this.apart, time - page);
        this.latency = settle(this.latency, Math.min(heavy, LATENCY_MOST));

        const now = Math.max(time, page + this.apart);

        return { heard: now - this.latency, now };
    }
}

function settle(value: number, reading: number): number {
    assert(Math.abs(value) !== Infinity, 'the value is infinite');
    assert(Number.isFinite(reading), 'the reading is not finite');

    if (Number.isNaN(value)) return reading;
    if (Math.abs(reading - value) > APART_MOST) return reading;

    const settled = value + (reading - value) * SETTLE;
    assert(Number.isFinite(settled), 'the smoothed value is not finite');

    return settled;
}
