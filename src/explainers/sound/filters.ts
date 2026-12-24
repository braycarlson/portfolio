import { assert } from '@/utils/assert';
import { SAMPLE_RATE } from './samples';

const FLAT = Math.SQRT1_2;

export interface Filter {
    readonly a: readonly [number, number];
    readonly b: readonly [number, number, number];
}

interface Turn {
    readonly cosine: number;
    readonly width: number;
}

function create_filter(b: readonly [number, number, number], { cosine, width }: Turn): Filter {
    assert(b.every(Number.isFinite), 'a filter is made of numbers');
    assert(Math.abs(cosine) <= 1, 'a filter turns by some angle');
    assert(width > 0, 'a filter has a width');

    const scale = 1 + width;
    const [first, second, third] = b;

    return {
        a: [-2 * cosine / scale, (1 - width) / scale],
        b: [first / scale, second / scale, third / scale],
    };
}

function find_turn(hertz: number, quality: number): Turn {
    assert(hertz > 0, 'a filter works around some frequency');
    assert(hertz < SAMPLE_RATE / 2, 'no sound is that high');
    assert(quality > 0, 'a filter has a quality');

    const turn = 2 * Math.PI * hertz / SAMPLE_RATE;

    return { cosine: Math.cos(turn), width: Math.sin(turn) / (2 * quality) };
}

export function create_bandpass(hertz: number, quality: number): Filter {
    assert(hertz > 0, 'a filter works around some frequency');
    assert(quality > 0, 'a filter has a quality');

    const turn = find_turn(hertz, quality);

    return create_filter([turn.width, 0, -turn.width], turn);
}

export function create_highpass(hertz: number, quality = FLAT): Filter {
    assert(hertz > 0, 'a filter works around some frequency');
    assert(quality > 0, 'a filter has a quality');

    const turn = find_turn(hertz, quality);
    const half = (1 + turn.cosine) / 2;

    return create_filter([half, -2 * half, half], turn);
}

export function create_lowpass(hertz: number, quality = FLAT): Filter {
    assert(hertz > 0, 'a filter works around some frequency');
    assert(quality > 0, 'a filter has a quality');

    const turn = find_turn(hertz, quality);
    const half = (1 - turn.cosine) / 2;

    return create_filter([half, 2 * half, half], turn);
}

export function filter_samples(
    samples: Float32Array,
    ...filters: readonly Filter[]
): Float32Array {
    assert(samples.length > 0, 'there is nothing to filter');
    assert(filters.length > 0, 'there is nothing to filter with');

    const filtered = Float64Array.from(samples);

    for (const { a: [back, further], b: [now, before, earlier] } of filters) {
        let [input, input_old, output, output_old] = [0, 0, 0, 0];

        for (let index = 0; index < filtered.length; index += 1) {
            const sample = filtered[index] ?? 0;

            const next = now * sample + before * input + earlier * input_old
                - back * output - further * output_old;

            [input, input_old, output, output_old] = [sample, input, next, output];
            filtered[index] = next;
        }
    }

    return Float32Array.from(filtered);
}
