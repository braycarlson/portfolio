import { clamp, mix_vector } from '@/explainers/engine/easing';
import { at, distance, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

const FINE = 3;

export interface Road {
    readonly long: number;
    readonly places: readonly Vector[];
}

export function follow(points: readonly Vector[], share: number): Vector {
    assert(points.length > 1, 'a path leads from one place to another');
    assert(Number.isFinite(share), 'a path is followed by a share');

    const last = points.length - 1;
    const along = clamp(share, 0, 1) * last;
    const index = Math.min(Math.floor(along), last - 1);
    const part = along - index;
    const before = at(points, Math.max(0, index - 1));
    const from = at(points, index);
    const to = at(points, index + 1);
    const after = at(points, Math.min(last, index + 2));
    const [square, cube] = [part ** 2, part ** 3];
    const pulls = [
        (2 * square - part - cube) / 2,
        (3 * cube - 5 * square + 2) / 2,
        (4 * square + part - 3 * cube) / 2,
        (cube - square) / 2,
    ] as const;

    return [
        before[0] * pulls[0] + from[0] * pulls[1] + to[0] * pulls[2] + after[0] * pulls[3],
        before[1] * pulls[0] + from[1] * pulls[1] + to[1] * pulls[2] + after[1] * pulls[3],
        before[2] * pulls[0] + from[2] * pulls[1] + to[2] * pulls[2] + after[2] * pulls[3],
    ];
}

export function survey(points: readonly Vector[], count: number): Road {
    assert(points.length > 1, 'a road leads from one place to another');
    assert(count > 1, 'a road is measured at more than one place');

    const last = count * FINE - 1;
    const fine = Array.from({ length: count * FINE }, (_, index) => follow(points, index / last));
    const sums = [0];

    for (let index = 1; index <= last; index += 1) {
        sums.push(at(sums, index - 1) + distance(at(fine, index - 1), at(fine, index)));
    }

    const long = at(sums, last);
    assert(long > 0, 'the road goes nowhere');

    const places: Vector[] = [];
    let slot = 1;

    for (let index = 0; index < count; index += 1) {
        const goal = long * index / (count - 1);

        for (let ahead = slot; ahead < last; ahead += 1) {
            if (at(sums, ahead) >= goal) break;

            slot = ahead + 1;
        }

        const [from, to] = [at(sums, slot - 1), at(sums, slot)];
        const share = to > from ? clamp((goal - from) / (to - from), 0, 1) : 0;
        places.push(mix_vector(at(fine, slot - 1), at(fine, slot), share));
    }

    return { long, places };
}

export function walk({ long, places }: Road, far: number): Vector {
    assert(long > 0, 'the road goes nowhere');
    assert(places.length > 1, 'a road leads from one place to another');
    assert(Number.isFinite(far), 'a walk goes some way');

    const last = places.length - 1;
    const spot = clamp(far / long, 0, 1) * last;
    const index = Math.min(Math.floor(spot), last - 1);

    return mix_vector(at(places, index), at(places, index + 1), spot - index);
}
