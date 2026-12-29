import { assert } from '@/assert';
import {
    add,
    at,
    cross,
    distance,
    dot,
    length,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';

type Face = readonly [Vector, Vector, Vector];

export class Surface {
    private readonly faces: readonly Face[];
    private readonly reaches: Float64Array;

    constructor(corners: ArrayLike<number>, places: ArrayLike<number>) {
        assert(corners.length > 0, 'the surface has no triangles');
        assert(corners.length % 3 === 0, 'the number of corners is not a multiple of 3');
        assert(places.length > 0, 'the list of positions is empty');

        function read_corner(slot: number): Vector {
            assert(slot < corners.length, 'the corner index is out of range');

            const first = at(corners, slot) * 3;

            return [at(places, first), at(places, first + 1), at(places, first + 2)];
        }

        this.faces = Array.from({ length: corners.length / 3 }, (_, face): Face => (
            [read_corner(face * 3), read_corner(face * 3 + 1), read_corner(face * 3 + 2)]
        ));

        this.reaches = Float64Array.from(this.faces, ([a, b, c]) => (
            Math.max(distance(a, b), distance(a, c))
        ));
    }

    public measure(spot: Vector): number {
        assert(spot.every(Number.isFinite), 'a coordinate of the spot is not finite');
        assert(this.faces.length > 0, 'the surface has no triangles');

        let least = Infinity;

        for (const [index, face] of this.faces.entries()) {
            const near = distance(spot, face[0]) - at(this.reaches, index);

            if (near < least) least = Math.min(least, measure_face(spot, face));
        }

        return least;
    }

    public pick(random: () => number): Vector {
        assert(this.faces.length > 0, 'the surface has no triangles');
        assert(typeof random === 'function', 'the random source is not a function');

        const [a, b, c] = at(this.faces, Math.floor(random() * this.faces.length));
        const [along, across] = [Math.sqrt(random()), random()];
        const side = add(scale(b, 1 - across), scale(c, across));

        return add(scale(a, 1 - along), scale(side, along));
    }
}

export function measure_edge(spot: Vector, from: Vector, to: Vector): number {
    assert(spot.length === 3, 'the spot does not have 3 coordinates');
    assert(from.length === to.length, 'the dimensions of the edge ends differ');

    const [way, toward] = [subtract(to, from), subtract(spot, from)];
    const share = Math.min(1, Math.max(0, dot(way, toward) / Math.max(dot(way, way), 1e-12)));

    return distance(toward, scale(way, share));
}

function measure_face(spot: Vector, face: Face): number {
    assert(face.length === 3, 'the triangle does not have 3 corners');
    assert(spot.length === 3, 'the spot does not have 3 coordinates');

    const [a, b, c] = face;
    const facing = cross(subtract(b, a), subtract(c, a));
    const size = length(facing);
    const edges = [[a, b], [b, c], [c, a]] as const;

    const above = size > 0 && edges.every(([from, to]) => (
        dot(cross(subtract(to, from), subtract(spot, from)), facing) >= 0
    ));

    const far = above
        ? Math.abs(dot(subtract(spot, a), facing)) / size
        : Math.min(...edges.map(([from, to]) => measure_edge(spot, from, to)));

    assert(far >= 0, 'the distance is negative');

    return far;
}
