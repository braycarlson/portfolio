import { assert } from '@/assert';

export function read_noise(slot: number): number {
    assert(Number.isFinite(slot), 'the noise input is not finite');

    const value = Math.sin(slot * 127.1 + 11.7) * 43758.5453;
    const noise = value - Math.floor(value);
    assert(noise >= 0, 'the noise value is negative');

    return noise;
}
