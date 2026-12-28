import { assert } from '@/assert';

export const PERIOD = 2048;

export function wrap(value: number, period: number): number {
    assert(period > 0, 'the period is empty');
    assert(Number.isFinite(value), 'the value is not a number');

    return value - Math.floor(value / period) * period;
}
