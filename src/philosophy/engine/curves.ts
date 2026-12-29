import { assert } from '@/assert';
import { at, type Pair } from './vector';

const PARTS_MORE = 40;
const STRIDE = 0.05;

export interface RingCurves {
    readonly heights: Float32Array;
    readonly slopes: Float32Array;
}

export function create_ring_curves(reach: number): RingCurves {
    assert(reach > 0, 'the reach of the ring curves is not positive');

    const samples = Math.ceil(reach / STRIDE) + 2;
    const heights = new Float32Array(samples);
    const slopes = new Float32Array(samples);

    for (let sample = 0; sample < samples; sample += 1) {
        const far = STRIDE * sample;
        const parts = Math.ceil(far / 2) + PARTS_MORE;
        let height = 0;
        let slope = 0;

        for (let part = 0; part < parts; part += 1) {
            const turn = Math.PI * (part + 0.5) / parts;
            const phase = far * Math.sin(turn);
            height += Math.cos(phase);
            slope -= Math.cos(turn - phase);
        }

        heights[sample] = height / parts;
        slopes[sample] = slope / parts;
    }

    return { heights, slopes };
}

export function read_ring({ heights, slopes }: RingCurves, far: number): Pair {
    assert(heights.length === slopes.length, 'the numbers of heights and slopes differ');
    assert(far >= 0, 'the distance is negative');

    const sample = far / STRIDE;
    const low = Math.floor(sample);
    const share = sample - low;
    const height = at(heights, low);
    const slope = at(slopes, low);

    return [
        height + (at(heights, low + 1) - height) * share,
        slope + (at(slopes, low + 1) - slope) * share,
    ];
}
