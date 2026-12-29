import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { CUBE_SIZE, GRAVITY } from '@/philosophy/engine/measures';
import { create_random } from '@/philosophy/engine/random';
import {
    add,
    at,
    distance,
    is_vector,
    normalize,
    QUATERNION_STILL,
    scale,
    subtract,
    turn_by,
    turn_vector,
    VECTOR_ZERO,
    type Quaternion,
    type Vector,
} from '@/philosophy/engine/vector';
import type { Bound } from '@/philosophy/engine/bounds';
import type { Uniforms } from '@/philosophy/engine/gpu';
import type { Pond } from '@/philosophy/engine/pond';

const CHIP_TOTAL = 4;
const CRACK_SPEED = 14;
const FORCE_WET = 0.4;
const JAM_DEPTH = 0.28;
const PIECE_GONE = -1.3;
const PROBE_SIDE = 30;
const PROBE_CELL = 2 * CUBE_SIZE / (PROBE_SIDE - 1);
const PROBE_TOTAL = PROBE_SIDE ** 3;
const ROUGH = 0.11;
const SKIN = 0.14;

interface Cut {
    readonly normal: Vector;
    readonly place: number;
    readonly rough: number;
    readonly wide: number;
}

interface Marks {
    readonly above: Uint16Array;
    readonly below: Uint16Array;
}

interface Piece {
    readonly above: readonly number[];
    readonly below: readonly number[];
    readonly half: Vector;
    readonly home: Vector;
    readonly middle: Vector;
    readonly reach: number;
}

type Sides = readonly [above: readonly number[], below: readonly number[]];

interface Part {
    clock: number;
    free: boolean;
    readonly home: Vector;
    push: Vector;
    readonly reach: number;
    readonly slip: Vector;
    spin: Vector;
    spot: Vector;
    readonly tilt: Vector;
    turn: Quaternion;
    wet: boolean;
}

function create_cut(normal: Vector, place: number, rough: number, wide: number): Cut {
    assert(is_vector(normal), 'the normal of the cut is not a valid vector');
    assert(Number.isFinite(place + rough), 'the position or the roughness is not finite');
    assert(wide > 0, 'the width of the cut is not positive');

    const size = distance(VECTOR_ZERO, normal);

    return { normal: normalize(normal), place: place / size, rough, wide };
}

const CUTS: readonly Cut[] = Object.freeze([
    create_cut([0.42, 0.70, 0.70], 1.16, 0.8, 1),
    create_cut([0.42, -0.70, 0.70], 1.20, -0.8, 1),
    create_cut([0.42, 0.70, -0.70], 1.20, 0.8, 1),
    create_cut([0.42, -0.70, -0.70], 1.20, -0.8, 1),
    create_cut([-0.45, 1, 0.25], 0.455, 1, 1.25),
    create_cut([1.30, 1, -0.20], 0.268, -0.9, 1),
    create_cut([-0.96, 1, 0.30], -0.37, 0.8, 0.7),
    create_cut([1.66, 1, 0.10], 0.115, -1, 0.8),
    create_cut([0.30, -0.376, 1], -0.284, 0.9, 0.6),
]);

function place_probe(index: number): Vector {
    assert(index >= 0, 'the probe index is negative');
    assert(index < PROBE_TOTAL, 'the probe index is out of range');

    const column = index % PROBE_SIDE;
    const row = Math.floor(index / PROBE_SIDE) % PROBE_SIDE;
    const layer = Math.floor(index / PROBE_SIDE ** 2);

    return [
        column * PROBE_CELL - CUBE_SIZE,
        row * PROBE_CELL - CUBE_SIZE,
        layer * PROBE_CELL - CUBE_SIZE,
    ];
}

function mark_probes(slack: number): Marks {
    assert(slack >= 0, 'the slack is negative');

    const above = new Uint16Array(PROBE_TOTAL);
    const below = new Uint16Array(PROBE_TOTAL);

    for (let probe = 0; probe < PROBE_TOTAL; probe += 1) {
        const [x, y, z] = place_probe(probe);
        let high = 0;
        let low = 0;

        for (let cut = 0; cut < CUTS.length; cut += 1) {
            const { normal, place } = at(CUTS, cut);
            const side = normal[0] * x + normal[1] * y + normal[2] * z - place;
            high |= side > -slack ? 1 << cut : 0;
            low |= side <= slack ? 1 << cut : 0;
        }

        above[probe] = high;
        below[probe] = low;
    }

    return { above, below };
}

function bits_of(places: readonly number[]): number {
    assert(places.length <= CUTS.length, 'the number of places exceeds the number of cuts');

    return places.reduce((sum, place) => sum + 2 ** place, 0);
}

function box_around(spots: readonly Vector[]): Pick<Piece, 'half' | 'middle'> {
    assert(spots.length > 0, 'the list of positions is empty');

    const first = at(spots, 0);

    const low = spots.reduce<Vector>(
        ([x, y, z], spot) => [Math.min(x, spot[0]), Math.min(y, spot[1]), Math.min(z, spot[2])],
        first,
    );

    const high = spots.reduce<Vector>(
        ([x, y, z], spot) => [Math.max(x, spot[0]), Math.max(y, spot[1]), Math.max(z, spot[2])],
        first,
    );

    const [x, y, z] = scale(subtract(high, low), 0.5);
    const room = PROBE_CELL / 2;

    return { half: [x + room, y + room, z + room], middle: scale(add(low, high), 0.5) };
}

function spots_within(marks: Marks, [above, below]: Sides): readonly Vector[] {
    assert(marks.above.length === marks.below.length, 'the numbers of marks differ');
    assert(above.length + below.length > 0, 'the piece has no cuts');

    const [high, low] = [bits_of(above), bits_of(below)];
    const spots: Vector[] = [];

    for (let probe = 0; probe < PROBE_TOTAL; probe += 1) {
        const missing = (high & ~(marks.above[probe] ?? 0)) | (low & ~(marks.below[probe] ?? 0));

        if (missing === 0) spots.push(place_probe(probe));
    }

    return spots;
}

function create_piece(exact: Marks, loose: Marks, sides: Sides): Piece {
    assert(exact.above.length === PROBE_TOTAL, 'the number of exact marks is incorrect');
    assert(loose.above.length === PROBE_TOTAL, 'the number of loose marks is incorrect');
    assert(sides.length === 2, 'the piece does not have 2 sides');

    const [above, below] = sides;
    const inside = spots_within(exact, sides);
    const total = inside.reduce((sum, spot) => add(sum, spot), VECTOR_ZERO);
    const home = scale(total, 1 / inside.length);
    const reach = inside.reduce((most, spot) => Math.max(most, distance(home, spot)), 0) + SKIN;

    return { above, below, ...box_around(spots_within(loose, sides)), home, reach };
}

function create_pieces(sides: readonly Sides[]): readonly Piece[] {
    assert(sides.length > 0, 'the list of sides is empty');

    const exact = mark_probes(0);
    const loose = mark_probes(ROUGH + PROBE_CELL);

    return Object.freeze(sides.map((side) => create_piece(exact, loose, side)));
}

const PIECES = create_pieces([
    [[0], []],
    [[1], []],
    [[2], []],
    [[3], []],
    [[4, 7], [0, 1, 2, 3]],
    [[4], [0, 1, 2, 3, 7]],
    [[5], [0, 1, 2, 3, 4]],
    [[], [0, 1, 2, 3, 4, 5, 6]],
    [[6, 8], [0, 1, 2, 3, 4, 5]],
    [[6], [0, 1, 2, 3, 4, 5, 8]],
]);

export const PIECE_TOTALS = Object.freeze({
    chip_total: CHIP_TOTAL,
    cut_total: CUTS.length,
    piece_total: PIECES.length,
});

function declare_list(kind: string, name: string, total: string, items: readonly string[]): string {
    assert(kind.length > 0, 'the type name is empty');
    assert(name.length > 0, 'the list name is empty');
    assert(total.endsWith('_total'), 'the name of the total does not end with _total');
    assert(items.length > 0, 'the list of items is empty');

    return `const ${kind} ${name}[${total}] = ${kind}[${total}](${items.join(', ')});`;
}

function spell(kind: string, values: readonly number[]): string {
    assert(kind.startsWith('vec'), 'the type is not a vector type');
    assert(values.length > 0, 'the list of values is empty');

    return `${kind}(${values.map((value) => value.toFixed(4)).join(', ')})`;
}

export const PIECE_LISTS = [
    declare_list(
        'int',
        'piece_above',
        'piece_total',
        PIECES.map(({ above }) => `${bits_of(above)}`),
    ),
    declare_list(
        'int',
        'piece_below',
        'piece_total',
        PIECES.map(({ below }) => `${bits_of(below)}`),
    ),
    declare_list(
        'vec4',
        'cut_planes',
        'cut_total',
        CUTS.map(({ normal, place }) => spell('vec4', [...normal, place])),
    ),
    declare_list(
        'vec2',
        'cut_looks',
        'cut_total',
        CUTS.map(({ rough, wide }) => spell('vec2', [rough, wide])),
    ),
    declare_list(
        'vec4',
        'piece_homes',
        'piece_total',
        PIECES.map(({ home, reach }) => spell('vec4', [...home, reach])),
    ),
].join('\n');

export const PIECES_NONE: Uniforms = Object.freeze({
    u_crack: 0,
    u_piece_spot: Object.freeze(Array.from({ length: PIECES.length * 4 }, () => 0)),
    u_piece_turn: Object.freeze(Array.from({ length: PIECES.length * 4 }, () => 0)),
});

export class BrokenCube {
    private readonly parts: readonly Part[];

    public clock = 0;
    public readonly from: Vector;

    constructor(from: Vector) {
        assert(is_vector(from), 'the start position is not a valid vector');

        const dice = create_random(23);
        this.from = from;

        this.parts = PIECES.map((piece, index) => (
            this.create_part(piece, index < CHIP_TOTAL, dice)
        ));
    }

    private crack(part: Part): void {
        assert(!part.free, 'the piece is already loose');

        const share = 1 - Math.exp(-Math.max(part.clock, 0) / 0.035);
        const moved = add(add(this.from, part.home), scale(part.slip, share));
        part.spot = add(moved, [this.jam, 0, 0]);
        part.turn = turn_by(QUATERNION_STILL, scale(part.tilt, share));
    }

    private create_part({ home, reach }: Piece, free: boolean, dice: () => number): Part {
        assert(reach > 0, 'the radius of the piece is not positive');
        assert(is_vector(home), 'the home position is not a valid vector');

        const [x, y, z] = home;
        const corner = [CUBE_SIZE - x, Math.abs(y) - 0.7, Math.abs(z) - 0.7] as const;
        const away = distance(VECTOR_ZERO, corner);
        const near = 1 - smooth(0.4, 1.7, away);

        const push = [
            -1.4 - 1.6 * dice(),
            y > 0 ? 1.4 + 1.2 * dice() : -0.9 - 0.8 * dice(),
            Math.sign(z) * (1.4 + 1.2 * dice()),
        ] as const;

        const slip = [
            0.05 * near * dice(),
            y * (0.012 + 0.02 * near),
            z * (0.010 + 0.02 * near),
        ] as const;

        const spin = [(dice() * 2 - 1) * 7, (dice() * 2 - 1) * 7, (dice() * 2 - 1) * 7] as const;
        const tilt = scale([dice() * 2 - 1, dice() * 2 - 1, dice() * 2 - 1], 0.008 + 0.045 * near);

        return {
            clock: free ? 0 : -(away + reach) / CRACK_SPEED,
            free,
            home,
            push,
            reach,
            slip,
            spin,
            spot: add(this.from, home),
            tilt,
            turn: QUATERNION_STILL,
            wet: false,
        };
    }

    private fall(part: Part, elapsed: number, pond: Pond): void {
        assert(part.free, 'the piece is not loose');
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(pond !== null, 'the pond is null');

        if (part.clock <= 0) return;

        const under = part.spot[1] < 0;
        const slowed = scale(part.push, under ? Math.exp(-7 * elapsed) : 1);
        part.push = add(slowed, [0, -GRAVITY * elapsed * (under ? 0.15 : 1), 0]);
        part.spot = add(part.spot, scale(part.push, elapsed));
        part.turn = turn_by(part.turn, scale(part.spin, elapsed));

        if (!under) return;
        if (part.wet) return;

        const { reach, spot } = part;
        part.wet = true;
        pond.cues.add('plunge', spot, FORCE_WET * reach);
        pond.ripple(at(spot, 0), at(spot, 2), 0.16 + 0.34 * reach, 0.04 + 0.10 * reach);
    }

    public get gone(): boolean {
        return this.parts.every(({ spot }) => spot[1] < PIECE_GONE);
    }

    public get jam(): number {
        const depth = JAM_DEPTH * (1 - Math.exp(-this.clock / 0.05));
        assert(depth >= 0, 'the jam depth is negative');

        return depth;
    }

    public get uniforms(): Uniforms {
        return {
            u_crack: clamp(this.clock * CRACK_SPEED, 0.001, 4),
            u_piece_spot: this.parts.flatMap(({ clock, free, spot }) => [
                ...spot,
                free ? clamp(clock * 6, 0, 1) : 0,
            ]),
            u_piece_turn: this.parts.flatMap(({ turn }) => turn),
        };
    }

    public advance(elapsed: number, pond: Pond): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(pond !== null, 'the pond is null');

        this.clock += elapsed;

        for (const part of this.parts) {
            part.clock += elapsed;

            if (part.free) {
                this.fall(part, elapsed, pond);
            } else {
                this.crack(part);
            }
        }
    }

    public bound(first: number): readonly Bound[] {
        assert(first >= 0, 'the bit index is negative');
        assert(this.parts.length > 0, 'the list of parts is empty');

        return this.parts.map(({ spot, turn }, index) => {
            const { half, home, middle } = at(PIECES, index);

            return {
                airy: false,
                index: first + index,
                size: half,
                spot: add(spot, turn_vector(subtract(middle, home), turn)),
                turn,
            };
        });
    }

    public drop(): void {
        const dice = create_random(41);

        for (const part of this.parts) {
            if (part.free) continue;

            const [x, , z] = part.home;
            part.clock = -0.14 * dice();
            part.free = true;

            part.push = [
                (x > 0 ? -1.2 : -0.5) - 0.6 * dice(),
                0.3 * dice(),
                z * 1.2 + 0.3 * (dice() * 2 - 1),
            ];

            part.spin = [z * 2.4 + dice() * 2 - 1, dice() * 2 - 1, 1.6 * (dice() * 2 - 1)];
        }
    }
}
