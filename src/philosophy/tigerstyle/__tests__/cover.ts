import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';

export type Lay = (corner: number) => Pair;

export function count_covers(corners: ArrayLike<number>, lay: Lay, spot: Pair): number {
    assert(corners.length % 3 === 0, 'the number of corners is not a multiple of 3');
    assert(spot.every(Number.isFinite), 'a coordinate of the spot is not finite');
    assert(typeof lay === 'function', 'the lay callback is not a function');

    let count = 0;

    for (let first = 0; first < corners.length; first += 3) {
        const places = [0, 1, 2].map((slot) => lay(at(corners, first + slot)));

        const sides = places.map((place, slot) => (
            Math.sign(read_side(place, at(places, (slot + 1) % 3), spot))
        ));

        count += Math.abs(sides.reduce((sum, side) => sum + side, 0)) === 3 ? 1 : 0;
    }

    assert(count <= corners.length / 3, 'the count exceeds the number of triangles');

    return count;
}

function read_side(from: Pair, to: Pair, spot: Pair): number {
    assert(from.length === to.length, 'the ends of the side have different dimensions');
    assert(spot.length === 2, 'the spot does not have 2 coordinates');

    return (to[0] - from[0]) * (spot[1] - from[1]) - (to[1] - from[1]) * (spot[0] - from[0]);
}
