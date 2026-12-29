import { assert } from '@/assert';
import { MEASURES } from '@/philosophy/engine/measures';
import {
    at,
    distance,
    dot,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import {
    BEAM_LONG,
    BEAM_SOFT,
    BEAM_SOFTENS,
    BEAM_TOTAL,
    HOLE_NEAR,
    HOLE_SOFTENS,
    MIRROR_RIM,
    MIRROR_SIZE,
    MIRROR_TOTAL,
    pack_rows,
    SHADE_SOFT,
    trace_ways,
    type Mirror,
    type Opening,
} from './mirrors';
import type { Uniforms } from '@/philosophy/engine/gpu';
import type { Wall } from '@/philosophy/engine/walls';

const BEAM_FAR = 2 * BEAM_LONG + 10;
const LIT_MOST = MIRROR_SIZE + BEAM_SOFT + BEAM_SOFTENS * BEAM_FAR;
const MARGIN = 0.01;
const RATE_LEAST = 1e-6;

type Row = readonly [number, number, number, number];

interface Beam {
    readonly far: number;
    readonly from: Vector;
    readonly near: number;
    readonly way: Vector;
    readonly wide: number;
    readonly widens: number;
}

export interface Shade {
    readonly size: number;
    readonly spot: Vector;
}

export interface Surroundings {
    readonly balls: readonly Shade[];
    readonly mirrors: readonly Mirror[];
    readonly opening: Opening;
    readonly wall: Wall;
}

function find_shades(beam: Beam, spared: readonly number[], around: Surroundings): Row {
    assert(around.mirrors.length <= MIRROR_TOTAL, 'there are too many mirrors');
    assert(beam.wide > 0, 'the width of the beam is not positive');
    assert(spared.length > 0, 'the list of spared mirrors is empty');

    const { balls, mirrors, wall } = around;

    const upright = mirrors.map(({ center, up }, index) => {
        if (!up) return false;
        if (spared.includes(index)) return false;

        return is_beside(beam, { size: MIRROR_SIZE + MIRROR_RIM, spot: center });
    });

    const [, balls_end] = find_span(balls.map((ball) => is_beside(beam, ball)));
    const [mirrors_first, mirrors_end] = find_span(upright);

    return [balls_end, mirrors_first, mirrors_end, is_crossed(beam, wall) ? 1 : 0];
}

function find_span(near: readonly boolean[]): Pair {
    assert(near.length <= MEASURES.ball_total, 'the number of objects exceeds the maximum');

    const first = near.indexOf(true);
    const end = near.lastIndexOf(true) + 1;
    assert(first < end, 'the range is empty');

    return [Math.max(0, first), end];
}

function is_beside(beam: Beam, { size, spot }: Shade): boolean {
    assert(beam.near <= beam.far, 'the near end of the beam is beyond the far end');
    assert(size > 0, 'the size of the object is not positive');
    assert(is_vector(spot), 'the shade position is not a valid vector');

    const { far, from, near, way, wide, widens } = beam;
    const across = subtract(spot, from);
    const along = dot(across, way);
    const room = size + SHADE_SOFT + MARGIN;

    if (along < near - room) return false;
    if (along > far + room) return false;

    const beside = length(subtract(across, scale(way, along)));

    return beside < wide + widens * Math.max(0, along + room) + room;
}

function is_crossed(beam: Beam, { shape, sunk }: Wall): boolean {
    assert(beam.near <= beam.far, 'the near end of the beam is beyond the far end');
    assert(shape.thick > 0, 'the thickness of the wall is not positive');
    assert(sunk >= 0, 'the depth of the wall is negative');

    const { from, way, wide, widens } = beam;
    const { height, thick, turned, x, z } = shape;
    const across = subtract(from, [x, height - sunk, z]);
    const halves = turned ? [shape.length, height, thick] : [thick, height, shape.length];
    const most = wide + widens * beam.far;

    const spans = halves.map((half, axis): Pair => {
        const rate = at(way, axis);
        const aside = most * Math.sqrt(Math.max(0, 1 - rate * rate));
        const room = half + aside + SHADE_SOFT + MARGIN;
        const start = at(across, axis);

        if (Math.abs(rate) < RATE_LEAST) {
            return Math.abs(start) < room ? [-Infinity, Infinity] : [Infinity, -Infinity];
        }

        const middle = -start / rate;
        const reach = room / Math.abs(rate);

        return [middle - reach, middle + reach];
    });

    const near = Math.max(beam.near, ...spans.map(([first]) => first));
    const far = Math.min(beam.far, ...spans.map(([, last]) => last));

    return near < far;
}

function trace_first({ size, spot }: Opening, next: Mirror | null): Beam {
    assert(next !== undefined, 'the next mirror is undefined');
    assert(size > 0, 'the size of the opening is not positive');
    assert(is_vector(spot), 'the position of the opening is not a valid vector');

    const off = subtract(spot, MEASURES.glass_center);
    const way = normalize(off);
    const wide = size + BEAM_SOFT + HOLE_SOFTENS;
    const widens = wide / length(off);

    if (!next) return { far: BEAM_FAR, from: spot, near: 0, way, wide, widens };

    const along = dot(subtract(next.center, spot), way);
    const near = (1 - HOLE_NEAR) * (along - LIT_MOST);

    return { far: along + LIT_MOST, from: spot, near, way, wide, widens };
}

function trace_next(from: Mirror, way: Vector, next: Mirror | null): Beam {
    assert(from.up, 'the mirror is not up');
    assert(next !== undefined, 'the next mirror is undefined');
    assert(Math.abs(length(way) - 1) < 0.01, 'the beam direction is not a unit vector');

    const far = next ? distance(from.center, next.center) + 2 * LIT_MOST : BEAM_FAR;
    const wide = Math.min(LIT_MOST, MIRROR_SIZE + BEAM_SOFT + BEAM_SOFTENS * far);

    return { far, from: from.center, near: -wide, way, wide, widens: 0 };
}

export function describe_shades(around: Surroundings): Uniforms {
    assert(around.balls.length <= MEASURES.ball_total, 'there are too many balls');
    assert(around.mirrors.length > 0, 'the list of mirrors is empty');

    const { mirrors, opening } = around;
    const ways = trace_ways(mirrors);

    const rows = ways.flatMap((way, index) => [null, mirrors[index] ?? null].map((goal) => {
        const spared = goal ? [index - 1, index] : [index - 1];

        const beam = index === 0
            ? trace_first(opening, goal)
            : trace_next(at(mirrors, index - 1), way, goal);

        return find_shades(beam, spared, around);
    }));

    const inner = rows.slice(0, -2).filter((_, index) => index % 2 === 1);
    const clear = inner.every(([balls, , mirrors_end, wall]) => balls + mirrors_end + wall === 0);

    return {
        u_beam_shades: pack_rows(rows, 2 * BEAM_TOTAL),
        u_beam_turns: clear ? 1 : BEAM_TOTAL,
    };
}
