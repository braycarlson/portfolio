import { assert } from '@/utils/assert';

const AXES = 3;
const LONG_LEAST = 1e-9;

export interface BodySource {
    readonly bones: Uint8Array;
    readonly corners: Uint32Array;
    readonly facings: Float32Array;
    readonly places: Float32Array;
    readonly weights: Float32Array;
}

export function create_facings(places: Float32Array, corners: Uint32Array): Float32Array {
    assert(places.length % AXES === 0, 'a place is missing a number');
    assert(corners.length % AXES === 0, 'a triangle has three corners');

    const facings = new Float32Array(places.length);

    for (let first = 0; first < corners.length; first += AXES) {
        const a = (corners[first] ?? 0) * AXES;
        const b = (corners[first + 1] ?? 0) * AXES;
        const c = (corners[first + 2] ?? 0) * AXES;

        for (let axis = 0; axis < AXES; axis += 1) {
            const next = (axis + 1) % AXES;
            const last = (axis + 2) % AXES;
            const from_next = places[a + next] ?? 0;
            const from_last = places[a + last] ?? 0;
            const b_next = (places[b + next] ?? 0) - from_next;
            const b_last = (places[b + last] ?? 0) - from_last;
            const c_next = (places[c + next] ?? 0) - from_next;
            const c_last = (places[c + last] ?? 0) - from_last;
            const turned = b_next * c_last - b_last * c_next;
            facings[a + axis] = (facings[a + axis] ?? 0) + turned;
            facings[b + axis] = (facings[b + axis] ?? 0) + turned;
            facings[c + axis] = (facings[c + axis] ?? 0) + turned;
        }
    }

    straighten(facings);

    return facings;
}

function straighten(facings: Float32Array): void {
    assert(facings.length % AXES === 0, 'a facing is missing a number');

    for (let first = 0; first < facings.length; first += AXES) {
        const x = facings[first] ?? 0;
        const y = facings[first + 1] ?? 0;
        const z = facings[first + 2] ?? 0;
        const long = Math.max(LONG_LEAST, Math.hypot(x, y, z));
        facings[first] = x / long;
        facings[first + 1] = y / long;
        facings[first + 2] = z / long;
    }
}
