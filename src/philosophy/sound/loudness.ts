import { assert } from '@/assert';
import { filter_samples, type Filter } from './filters';
import { count_samples, SAMPLE_RATE } from './samples';

const OFFSET = -0.691;
const SILENCE = -120;
const STRIDE_SECONDS = 0.01;
const WINDOW_SECONDS = 0.4;

const HEAD = Object.freeze<Filter>({
    a: [-1.69065929318241, 0.73248077421585],
    b: [1.53512485958697, -2.69169618940638, 1.19839281085285],
});

const LOW_CUT = Object.freeze<Filter>({
    a: [-1.99004745483398, 0.99007225036621],
    b: [1, -2, 1],
});

export function level_to(samples: Float32Array, loudness: number): Float32Array {
    assert(samples.length > 0, 'the list of samples is empty');
    assert(loudness > SILENCE, 'the loudness is not above the level of silence');

    const gain = 10 ** ((loudness - measure_loudness(samples)) / 20);
    assert(Number.isFinite(gain), 'the gain is not finite');

    return samples.map((sample) => gain * sample);
}

export function measure_loudness(samples: Float32Array): number {
    assert(samples.length > 0, 'the list of samples is empty');
    assert(SAMPLE_RATE === 48_000, 'the sample rate is not 48 kHz');

    const window = count_samples(WINDOW_SECONDS);
    const stride = count_samples(STRIDE_SECONDS);
    const weighted = filter_samples(samples, HEAD, LOW_CUT);
    const sums = new Float64Array(weighted.length + 1);

    for (let index = 0; index < weighted.length; index += 1) {
        sums[index + 1] = (sums[index] ?? 0) + (weighted[index] ?? 0) ** 2;
    }

    let loudest = 0;

    for (let end = stride; end < weighted.length + stride; end += stride) {
        const high = sums[Math.min(end, weighted.length)] ?? 0;
        const low = sums[Math.max(0, end - window)] ?? 0;
        loudest = Math.max(loudest, (high - low) / window);
    }

    const loudness = loudest > 0 ? OFFSET + 10 * Math.log10(loudest) : SILENCE;
    assert(loudness >= SILENCE, 'the loudness is below the level of silence');

    return loudness;
}
