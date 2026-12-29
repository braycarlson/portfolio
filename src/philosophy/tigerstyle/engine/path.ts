import { assert } from '@/assert';
import { clamp, mix_vector } from '@/philosophy/engine/easing';
import { at, distance, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';

const FINE = 3;

export interface Road {
    readonly long: number;
    readonly places: readonly Vector[];
}

export function follow(points: readonly Vector[], share: number): Vector {
    assert(points.length > 1, 'the path has fewer than 2 points');
    assert(Number.isFinite(share), 'the share along the path is not finite');

    const last = points.length - 1;
    const along = clamp(share, 0, 1) * last;
    const index = Math.min(Math.floor(along), last - 1);
    const part = along - index;
    const square = part ** 2;
    const cube = part ** 3;
    const from = points[index] ?? VECTOR_ZERO;
    const to = points[index + 1] ?? VECTOR_ZERO;
    const before = points[index - 1] ?? from;
    const after = points[index + 2] ?? to;
    const a = (2 * square - part - cube) / 2;
    const b = (3 * cube - 5 * square + 2) / 2;
    const c = (4 * square + part - 3 * cube) / 2;
    const d = (cube - square) / 2;

    return [
        before[0] * a + from[0] * b + to[0] * c + after[0] * d,
        before[1] * a + from[1] * b + to[1] * c + after[1] * d,
        before[2] * a + from[2] * b + to[2] * c + after[2] * d,
    ];
}

export function survey(points: readonly Vector[], count: number): Road {
    assert(points.length > 1, 'the road has fewer than 2 points');
    assert(count > 1, 'the number of places is less than 2');

    const last = count * FINE - 1;
    const fine: Vector[] = [];
    const places: Vector[] = [];
    const sums = new Float64Array(count * FINE);
    let before = follow(points, 0);
    let long = 0;
    let slot = 1;

    for (let index = 0; index <= last; index += 1) {
        const place = follow(points, index / last);
        long += distance(before, place);
        fine.push(place);
        sums[index] = long;
        before = place;
    }

    assert(long > 0, 'the length of the road is not positive');

    for (let index = 0; index < count; index += 1) {
        const goal = long * index / (count - 1);

        for (let ahead = slot; ahead < last; ahead += 1) {
            if ((sums[ahead] ?? 0) >= goal) break;

            slot = ahead + 1;
        }

        const from = sums[slot - 1] ?? 0;
        const to = sums[slot] ?? 0;
        const share = to > from ? clamp((goal - from) / (to - from), 0, 1) : 0;
        places.push(mix_vector(at(fine, slot - 1), at(fine, slot), share));
    }

    return { long, places };
}

export function walk({ long, places }: Road, far: number): Vector {
    assert(long > 0, 'the length of the road is not positive');
    assert(places.length > 1, 'the road has fewer than 2 places');
    assert(Number.isFinite(far), 'the distance along the road is not finite');

    const last = places.length - 1;
    const spot = clamp(far / long, 0, 1) * last;
    const index = Math.min(Math.floor(spot), last - 1);

    return mix_vector(at(places, index), at(places, index + 1), spot - index);
}
