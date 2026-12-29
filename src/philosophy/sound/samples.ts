import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';

export const SAMPLE_RATE = 48_000;

export function count_samples(seconds: number): number {
    assert(seconds >= 0, 'the duration is negative');

    const count = Math.round(seconds * SAMPLE_RATE);
    assert(Number.isSafeInteger(count), 'the number of samples is not a safe integer');

    return count;
}

export function create_samples(seconds: number): Float32Array {
    assert(seconds > 0, 'the duration is not positive');

    return new Float32Array(count_samples(seconds));
}

export function fade_edges(samples: Float32Array, first: number, last: number): void {
    assert(Math.min(first, last) >= 0, 'a fade time is negative');
    assert(count_samples(first + last) <= samples.length, 'the fades are longer than the samples');

    const { length } = samples;
    const [rising, falling] = [count_samples(first), count_samples(last)];

    for (let index = 0; index < rising; index += 1) {
        samples[index] = (samples[index] ?? 0) * smooth(0, rising, index);
    }

    for (let index = 0; index < falling; index += 1) {
        const place = length - 1 - index;
        samples[place] = (samples[place] ?? 0) * smooth(0, falling, index);
    }
}

export function find_peak(samples: Float32Array): number {
    assert(samples.length > 0, 'the list of samples is empty');

    let peak = 0;

    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));

    assert(Number.isFinite(peak), 'the peak is not finite');

    return peak;
}

export function mix_into(
    target: Float32Array,
    source: Float32Array,
    gain: number,
    seconds = 0,
): void {
    assert(target.length > 0, 'the target buffer is empty');
    assert(source.length > 0, 'the source buffer is empty');
    assert(Number.isFinite(gain), 'the gain is not finite');
    assert(seconds >= 0, 'the start time is negative');

    const start = count_samples(seconds);
    const total = Math.min(source.length, target.length - start);

    for (let index = 0; index < total; index += 1) {
        target[start + index] = (target[start + index] ?? 0) + gain * (source[index] ?? 0);
    }
}

export function to_gain(decibels: number): number {
    assert(Number.isFinite(decibels), 'the level in decibels is not finite');

    const gain = 10 ** (decibels / 20);
    assert(gain > 0, 'the gain is not positive');

    return gain;
}
