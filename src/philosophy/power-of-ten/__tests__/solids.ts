import { assert } from '@/assert';
import { MEASURES } from '@/philosophy/engine/measures';
import {
    add,
    at,
    cross,
    dot,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    turn_vector,
    type Pair,
    type Quaternion,
    type Vector,
} from '@/philosophy/engine/vector';
import { RAFT } from '../scenes/dynamic-memory/raft';
import { MIRROR_SIZE } from '../scenes/pointers/mirrors';
import type { Uniforms, UniformValue } from '@/philosophy/engine/gpu';
import type { World } from '@/philosophy/engine/world';

const AXES_WALL: Axes = Object.freeze([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const);
const AXES_WALL_TURNED: Axes = Object.freeze([[0, 0, 1], [0, 1, 0], [1, 0, 0]] as const);
const CRACK_WIDEST = 0.17;
const MIRROR_FRAME = 0.075;
const MIRROR_THICK = 0.05;
const PLINTH_HALF = 2;
const PLINTH_JOINT = 0.02;
const RAFT_SUNK = -2.5;
const RIM_PARTS = 16;
const STONE_SUNK = -0.55;

const { glass_center, glass_radius, glass_thick, plinth_half, stone_deep, stone_half } = MEASURES;

const SEATS: readonly Pair[] = Object.freeze([-1, 0, 1].flatMap((column) => {
    return [-0.5, 0.5].map((row) => [RAFT.seat_stride * column, RAFT.seat_stride * row] as const);
}));

const STONE_HALVES: Vector = Object.freeze([stone_half, stone_deep, stone_half] as const);

type Axes = readonly [Vector, Vector, Vector];
type Row = readonly [number, number, number, number];

interface Bore {
    readonly along: 0 | 1;
    readonly radius: number;
    readonly spots: readonly Pair[];
}

interface Shape {
    readonly axes: Axes;
    readonly center: Vector;
    readonly halves: Vector;
}

export interface Solid {
    readonly edges: readonly Vector[];
    readonly name: string;
    gap_to(spot: Vector): number;
}

function axes_of(turn: Quaternion): Axes {
    assert(turn.every(Number.isFinite), 'a component of the quaternion is not finite');

    return [
        turn_vector([1, 0, 0], turn),
        turn_vector([0, 1, 0], turn),
        turn_vector([0, 0, 1], turn),
    ];
}

function is_list(value: UniformValue | undefined): value is ArrayLike<number> {
    assert(value !== null, 'the uniform value is null');

    return typeof value === 'object' ? 'length' in value : false;
}

function rows_of(values: Uniforms, name: string): readonly Row[] {
    assert(values !== null, 'the list of values is null');
    assert(name.startsWith('u'), 'the uniform name does not start with u');

    const list = values[name];

    if (!is_list(list)) return [];

    return Array.from({ length: Math.floor(list.length / 4) }, (_, row) => [
        at(list, 4 * row),
        at(list, 4 * row + 1),
        at(list, 4 * row + 2),
        at(list, 4 * row + 3),
    ]);
}

class Block implements Solid {
    private readonly bore: Bore | null;
    private readonly shape: Shape;

    public readonly name: string;

    constructor(name: string, shape: Shape, bore: Bore | null = null) {
        assert(name.length > 0, 'the block name is empty');
        assert(is_vector(shape.center, shape.halves), 'the center or size is not a valid vector');
        assert(bore === null || bore.radius >= 0, 'the radius of the bore is negative');

        this.bore = bore;
        this.name = name;
        this.shape = shape;
    }

    private gap_inside(own: Vector, { along, radius, spots }: Bore): number | null {
        assert(is_vector(own), 'the local position is not a valid vector');
        assert(along < 2, 'the axis of the bore is out of range');
        assert(radius >= 0, 'the radius of the bore is negative');
        assert(spots.length > 0, 'the bore has no positions');

        const beside = [own[1 - along] ?? 0, own[2]] as const;
        const fars = spots.map((spot) => Math.hypot(beside[0] - spot[0], beside[1] - spot[1]));
        const far = Math.min(...fars);

        if (far >= radius) return null;

        const above = Math.max(Math.abs(own[along]) - this.shape.halves[along], 0);
        const gap = Math.hypot(radius - far, above);
        assert(Number.isFinite(gap), 'the distance to the bore is not finite');

        return gap;
    }

    public get edges(): readonly Vector[] {
        const { axes, center, halves } = this.shape;

        return Array.from({ length: 8 }, (_, corner) => {
            return axes.reduce((spot, axis, index) => {
                const side = (corner >> index) % 2 === 0 ? -1 : 1;

                return add(spot, scale(axis, side * at(halves, index)));
            }, center);
        });
    }

    public gap_to(spot: Vector): number {
        assert(is_vector(spot), 'the position is not a valid vector');

        const { axes, center, halves } = this.shape;
        const offset = subtract(spot, center);
        const own = [dot(offset, axes[0]), dot(offset, axes[1]), dot(offset, axes[2])] as const;
        const inside = this.bore ? this.gap_inside(own, this.bore) : null;

        if (inside !== null) return inside;

        const [x, y, z] = own.map((part, axis) => Math.abs(part) - at(halves, axis));
        const over = [x ?? 0, y ?? 0, z ?? 0] as const;
        const outside = Math.hypot(...over.map((part) => Math.max(part, 0)));
        const gap = outside + Math.min(Math.max(...over), 0);
        assert(Number.isFinite(gap), 'the distance to the block is not finite');

        return gap;
    }
}

class Bowl implements Solid {
    private readonly center: Vector;

    public readonly edges = [];
    public readonly name = 'bowl';

    constructor(center: Vector) {
        assert(is_vector(center), 'the center of the bowl is not a valid vector');

        this.center = center;
    }

    public gap_to(spot: Vector): number {
        assert(is_vector(spot), 'the position is not a valid vector');

        const own = subtract(spot, this.center);
        const rim = Math.hypot(Math.hypot(own[0], own[2]) - glass_radius, own[1]);
        const shell = Math.abs(length(own) - glass_radius);
        const gap = (own[1] > 0 ? rim : shell) - glass_thick;
        assert(Number.isFinite(gap), 'the distance to the bowl is not finite');

        return gap;
    }
}

class Disc implements Solid {
    private readonly center: Vector;
    private readonly face: Vector;

    public readonly name = 'mirror';

    constructor(center: Vector, face: Vector) {
        assert(is_vector(center), 'the center of the mirror is not a valid vector');
        assert(Math.abs(length(face) - 1) < 0.001, 'the mirror direction is not a unit vector');

        this.center = center;
        this.face = face;
    }

    public get edges(): readonly Vector[] {
        const across = normalize(cross(this.face, [0, 1, 0]));
        const up = cross(across, this.face);

        return Array.from({ length: RIM_PARTS }, (_, part) => {
            const turn = 2 * Math.PI * part / RIM_PARTS;
            const reach = MIRROR_SIZE + MIRROR_FRAME;
            const aside = scale(across, reach * Math.cos(turn));

            return add(add(this.center, aside), scale(up, reach * Math.sin(turn)));
        });
    }

    public gap_to(spot: Vector): number {
        assert(is_vector(spot), 'the position is not a valid vector');

        const own = subtract(spot, this.center);
        const above = dot(own, this.face);
        const beside = length(subtract(own, scale(this.face, above)));
        const past = Math.max(beside - MIRROR_SIZE - MIRROR_FRAME, 0);
        const gap = Math.hypot(past, Math.max(Math.abs(above) - MIRROR_THICK, 0));
        assert(Number.isFinite(gap), 'the distance to the mirror is not finite');

        return gap;
    }
}

function find_halves(values: Uniforms): readonly Solid[] {
    assert(values !== null, 'the list of values is null');

    const turns = rows_of(values, 'u_half_turns');

    return rows_of(values, 'u_halves').map(([x, y, z], index) => {
        const axes = axes_of(at(turns, index));
        const inward = index === 0 ? 1 : -1;
        const center = add([x, y, z], scale(axes[0], inward * CRACK_WIDEST / 2));
        const halves = [(stone_half + CRACK_WIDEST) / 2, stone_deep, stone_half] as const;

        return new Block('half of a stone', { axes, center, halves });
    });
}

function find_mirrors(values: Uniforms): readonly Solid[] {
    assert(values !== null, 'the list of values is null');

    const faces = rows_of(values, 'u_mirror_faces');
    const stands = rows_of(values, 'u_mirror_stands');

    return rows_of(values, 'u_mirrors').flatMap(([x, y, z, seen], index) => {
        if (seen === 0) return [];

        const [far, up, near] = at(faces, index);
        const axes = axes_of(at(stands, index));
        const center = add([x, y, z], scale(axes[1], -glass_center[1]));

        return [
            new Disc([x, y, z], [far, up, near]),
            new Block('stand of a mirror', { axes, center, halves: STONE_HALVES }),
        ];
    });
}

function find_raft(values: Uniforms): readonly Solid[] {
    assert(values !== null, 'the list of values is null');

    const basis = values['u_raft_basis'];
    const [place] = rows_of(values, 'u_raft');

    if (!is_list(basis)) return [];
    if (!place) return [];
    if (place[1] < RAFT_SUNK) return [];

    const axes = [0, 3, 6].map((from) => {
        return [at(basis, from), at(basis, from + 1), at(basis, from + 2)] as const;
    });

    const shape = {
        axes: [at(axes, 0), at(axes, 1), at(axes, 2)] as const,
        center: [place[0], place[1], place[2]] as const,
        halves: RAFT.raft_half,
    };

    const bore = { along: 1, radius: place[3], spots: SEATS } as const;

    return [new Block('raft', shape, bore)];
}

function find_stones({ stones }: World): readonly Solid[] {
    assert(stones.count <= MEASURES.stone_total, 'the number of stones exceeds the capacity');

    return Array.from({ length: stones.count }, (_, index) => stones.slab(index))
        .filter(({ center }) => center[1] > STONE_SUNK)
        .map(({ center, turn }) => {
            return new Block('stone', { axes: axes_of(turn), center, halves: STONE_HALVES });
        });
}

export function find_walls(values: Uniforms): readonly Solid[] {
    assert(values !== null, 'the list of values is null');

    const sizes = rows_of(values, 'u_wall_sizes');

    return rows_of(values, 'u_wall_places').flatMap(([x, z, sunk, turned], index) => {
        const [long, high, thick, hole] = at(sizes, index);

        if (sunk > 2 * high) return [];

        const shape = {
            axes: turned === 1 ? AXES_WALL_TURNED : AXES_WALL,
            center: [x, high - sunk, z] as const,
            halves: [thick, high, long] as const,
        };

        return [new Block('wall', shape, { along: 0, radius: hole, spots: [[0, 0]] })];
    });
}

export function find_props(values: Uniforms): readonly Solid[] {
    assert(values !== null, 'the list of values is null');

    return [
        ...find_halves(values),
        ...find_mirrors(values),
        ...find_raft(values),
        ...find_walls(values),
    ];
}

export function find_solids(world: World, values: Uniforms): readonly Solid[] {
    assert(world.movers.length > 0, 'the world has no movers');
    assert(values !== null, 'the list of values is null');

    const { sunk, whole } = world.glass;
    const [x, y, z] = glass_center;
    const top = y - glass_radius + PLINTH_JOINT - sunk;

    const plinth = new Block('plinth', {
        axes: AXES_WALL,
        center: [x, top - PLINTH_HALF, z],
        halves: [plinth_half, PLINTH_HALF, plinth_half],
    });

    return [
        plinth,
        ...whole ? [new Bowl([x, y - sunk, z])] : [],
        ...find_stones(world),
        ...find_walls(values),
        ...find_raft(values),
        ...find_mirrors(values),
    ];
}
