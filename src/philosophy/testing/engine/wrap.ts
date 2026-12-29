import { assert } from '@/assert';

export const PERIOD = 2048;

export function wrap(value: number, period: number): number {
    assert(period > 0, 'the period is not positive');
    assert(Number.isFinite(value), 'the value is not finite');

    return value - Math.floor(value / period) * period;
}
