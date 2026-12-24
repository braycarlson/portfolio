import { assert } from '@/utils/assert';

export function read_noise(slot: number): number {
    assert(Number.isFinite(slot), 'noise is read at a number');

    const value = Math.sin(slot * 127.1 + 11.7) * 43758.5453;
    const noise = value - Math.floor(value);
    assert(noise >= 0, 'noise is never negative');

    return noise;
}
