import { assert } from '@/utils/assert';
import { MEASURES } from './measures';
import { add, is_vector, VECTOR_UP, type Pair, type Vector } from './vector';

export interface Barrier {
    beside(spot: Vector): number;
    distance(spot: Vector): number;
}

export interface Ground {
    readonly drag: number;
    readonly rate: number;
    readonly reach: number;
    readonly rebound: number;
    readonly up: Vector;
    carry(offset: Pair, weight: number): void;
    place(offset: Pair, size: number): Vector;
    strike(offset: Pair, push: Vector): void;
}

export class Nest implements Ground {
    public readonly drag = 0.16;
    public readonly rate = 15;
    public readonly reach = 0.06;
    public readonly rebound = 0.3;
    public readonly up = VECTOR_UP;

    public carry(offset: Pair, weight: number): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'what is carried lies somewhere');
        assert(weight > 0, 'what is carried weighs something');
    }

    public place(offset: Pair, size: number): Vector {
        assert(Number.isFinite(offset[0] + offset[1]), 'what lies in the glass lies somewhere');
        assert(size > 0, 'what lies in the glass can be seen');

        const { glass_center, glass_radius, glass_thick } = MEASURES;
        const [x, y, z] = glass_center;
        const room = Math.max(glass_radius - glass_thick - size, 0);
        const deep = Math.sqrt(Math.max(room ** 2 - offset[0] ** 2 - offset[1] ** 2, 0));

        return [x + offset[0], y - deep, z + offset[1]];
    }

    public strike(offset: Pair, push: Vector): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'a hit lands somewhere');
        assert(is_vector(push), 'a hit pushes some way');
    }
}

export class Plinth implements Ground {
    private readonly center: Vector;

    public readonly drag = 0.4;
    public readonly rate = 6;
    public readonly reach = 0.2;
    public readonly rebound = 0.2;
    public sunk = 0;
    public readonly up = VECTOR_UP;

    constructor(center: Vector) {
        assert(is_vector(center), 'a plinth stands somewhere');

        this.center = center;
    }

    public carry(offset: Pair, weight: number): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'what is carried lies somewhere');
        assert(weight > 0, 'what is carried weighs something');
    }

    public place(offset: Pair, size: number): Vector {
        assert(Number.isFinite(offset[0] + offset[1]), 'what stands on it stands somewhere');
        assert(size > 0, 'what stands on it can be seen');

        return add(this.center, [offset[0], size - this.sunk, offset[1]]);
    }

    public strike(offset: Pair, push: Vector): void {
        assert(Number.isFinite(offset[0] + offset[1]), 'a hit lands somewhere');
        assert(is_vector(push), 'a hit pushes some way');
    }
}
