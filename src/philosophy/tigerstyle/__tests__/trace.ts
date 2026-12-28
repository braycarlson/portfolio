import { assert } from '@/assert';
import { distance, is_vector, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';

export const SUDDEN = 0.08;

export interface Trace {
    readonly steps: [number, number];
    place: Vector;
}

export function create_trace(): Trace {
    return { place: VECTOR_ZERO, steps: [0, 0] };
}

export function find_leap(trace: Trace, place: Vector): number {
    assert(is_vector(place), 'a point is somewhere');
    assert(trace.steps.every((step) => step >= 0), 'a step has a length');

    const { steps } = trace;
    const step = distance(place, trace.place);
    const leap = steps[1] - Math.max(steps[0], step);
    [steps[0], steps[1]] = [steps[1], step];
    trace.place = place;
    assert(!Number.isNaN(leap), 'a leap has a length');

    return leap;
}
