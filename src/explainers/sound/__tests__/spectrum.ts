import { assert } from '@/utils/assert';
import { transform } from '../fourier';
import { SAMPLE_RATE } from '../samples';

function hertz_of(powers: Float64Array): number {
    assert(powers.length > 1, 'a spectrum has more than one pitch');

    const hertz = SAMPLE_RATE / (2 * powers.length);
    assert(hertz > 0, 'the pitches are apart');

    return hertz;
}

export function find_pitch(powers: Float64Array, low: number, high: number): number {
    assert(powers.length > 2, 'a spectrum has more than one pitch');
    assert(low > 0, 'a pitch is above zero');
    assert(high > low, 'there is nothing between the two pitches');

    const each = hertz_of(powers);
    const first = Math.max(1, Math.ceil(low / each));
    const last = Math.min(powers.length - 2, Math.floor(high / each));
    let best = first;

    for (let index = first; index <= last; index += 1) {
        if ((powers[index] ?? 0) > (powers[best] ?? 0)) best = index;
    }

    const [before, top, after] = [best - 1, best, best + 1].map((index) => {
        return Math.log((powers[index] ?? 0) + Number.MIN_VALUE);
    }) as [number, number, number];

    const lean = (before - after) / (2 * (before - 2 * top + after));
    const pitch = (best + lean) * each;
    assert(Number.isFinite(pitch), 'there is no strongest pitch');

    return pitch;
}

export function measure_powers(samples: Float32Array, length = samples.length): Float64Array {
    assert(samples.length > 1, 'silence has no pitch');
    assert(length >= samples.length, 'the sound is cut off');

    const total = 2 ** Math.ceil(Math.log2(length));
    const imaginary = new Float64Array(total);
    const real = new Float64Array(total);
    real.set(samples);
    transform({ imaginary, real });

    return real.slice(0, total / 2).map((value, index) => {
        return value ** 2 + (imaginary[index] ?? 0) ** 2;
    });
}

export function share_of(powers: Float64Array, low: number, high: number): number {
    assert(powers.length > 1, 'a spectrum has more than one pitch');
    assert(low >= 0, 'no pitch is below zero');
    assert(high > low, 'there is nothing between the two pitches');

    const each = hertz_of(powers);
    let [inside, total] = [0, 0];

    for (const [index, power] of powers.entries()) {
        const hertz = index * each;
        const within = hertz >= low ? hertz < high : false;
        inside += within ? power : 0;
        total += power;
    }

    assert(total > 0, 'silence has no pitch');

    return inside / total;
}
