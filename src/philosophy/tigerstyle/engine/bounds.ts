import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { AFFINE_FIELDS, type Affine } from './affine';
import type { View } from './view';

const AXES = 3;
const BALL_BONE = 4;
const BALL_FIELDS = 5;
const CELL = 8;
const CELLS_MOST = 200;
const GRID_MOST = 2 ** 20;
const HOLDS = 4;
const MARGIN = 1;

export type Plane = readonly [number, number, number, number];

export interface Skin {
    readonly bones: Uint8Array;
    readonly places: Float32Array;
    readonly weights: Float32Array;
    readonly wide?: number;
}

interface Box {
    readonly highs: Float32Array;
    readonly lows: Float32Array;
}

interface Grid {
    readonly firsts: Uint32Array;
    readonly lows: Float32Array;
    readonly parts: Uint8Array;
    readonly shares: Float32Array;
}

function create_grid(count: number): Grid {
    assert(count > 0, 'the number of bones is not positive');
    assert(Number.isInteger(count), 'the number of bones is not an integer');

    return {
        firsts: Uint32Array.from({ length: count + 1 }, (_, bone) => bone),
        lows: new Float32Array(count * AXES),
        parts: new Uint8Array(count * AXES).fill(1),
        shares: new Float32Array(count * AXES),
    };
}

function find_cell(grid: Grid, bone: number, places: Float32Array, first: number): number {
    assert(bone * AXES < grid.parts.length, 'the bone index is out of range');
    assert(first + AXES <= places.length, 'the position offset is out of range');

    let cell = 0;

    for (let axis = 0; axis < AXES; axis += 1) {
        const slot = bone * AXES + axis;
        const parts = grid.parts[slot] ?? 1;
        const along = (places[first + axis] ?? 0) - (grid.lows[slot] ?? 0);
        const step = Math.floor(along * (grid.shares[slot] ?? 0));
        cell = cell * parts + Math.min(parts - 1, step);
    }

    const found = (grid.firsts[bone] ?? 0) + cell;
    assert(found < (grid.firsts[bone + 1] ?? 0), 'the cell index is out of range for the bone');

    return found;
}

function is_outside(balls: Float32Array, plane: Plane): boolean {
    assert(balls.length % BALL_FIELDS === 0, 'the length of the ball data is incorrect');
    assert(plane.length === 4, 'the plane does not have 4 elements');

    for (let first = 0; first < balls.length; first += BALL_FIELDS) {
        if (read_level(plane, balls, first) + (balls[first + AXES] ?? 0) > 0) return false;
    }

    return true;
}

function is_within(balls: Float32Array, first: number, planes: readonly Plane[]): boolean {
    assert(balls.length % BALL_FIELDS === 0, 'the length of the ball data is incorrect');
    assert(first >= 0, 'the ball offset is negative');
    assert(planes.length > 0, 'the list of planes is empty');

    const size = balls[first + AXES] ?? 0;

    for (const plane of planes) {
        if (read_level(plane, balls, first) + size <= 0) return false;
    }

    return true;
}

function measure(skins: readonly Skin[], grid: Grid): Box {
    assert(skins.length > 0, 'the list of skins is empty');
    assert(grid.firsts.length > 1, 'the grid has no cells');

    const count = grid.firsts[grid.firsts.length - 1] ?? 0;
    const highs = new Float32Array(count * AXES).fill(-Infinity);
    const lows = new Float32Array(count * AXES).fill(Infinity);

    for (const { bones, places, weights, wide } of skins) {
        assert(bones.length === weights.length, 'the numbers of bone indices and weights differ');
        assert(places.length * HOLDS >= bones.length * AXES, 'the list of positions is too short');

        const size = places.length * HOLDS / Math.max(1, bones.length);

        for (let hold = 0; hold < bones.length; hold += 1) {
            if ((weights[hold] ?? 0) === 0) continue;

            const first = Math.floor(hold / HOLDS) * size;
            const half = wide === undefined ? 0 : (places[first + wide] ?? 0) / 2;
            const slot = find_cell(grid, bones[hold] ?? 0, places, first) * AXES;

            for (let axis = 0; axis < AXES; axis += 1) {
                const place = places[first + axis] ?? 0;
                highs[slot + axis] = Math.max(highs[slot + axis] ?? 0, place + half);
                lows[slot + axis] = Math.min(lows[slot + axis] ?? 0, place - half);
            }
        }
    }

    return { highs, lows };
}

function read_level(plane: Plane, balls: Float32Array, first: number): number {
    assert(plane.length === 4, 'the plane does not have 4 elements');
    assert(first >= 0, 'the ball offset is negative');
    assert(balls.length > first, 'the ball offset is out of range');

    const across = plane[0] * (balls[first] ?? 0) + plane[1] * (balls[first + 1] ?? 0);
    const level = across + plane[2] * (balls[first + 2] ?? 0) + plane[3];
    assert(Number.isFinite(level), 'the distance from the ball to the plane is not finite');

    return level;
}

function split({ highs, lows }: Box): Grid {
    assert(highs.length === lows.length, 'the numbers of high and low coordinates differ');
    assert(highs.length % AXES === 0, 'the number of coordinates is not a multiple of 3');

    const sizes = highs.map((high, slot) => Math.max(0, high - at(lows, slot)));
    const parts = Uint8Array.from(sizes, (size) => clamp(Math.ceil(size / CELL), 1, CELLS_MOST));
    const firsts = new Uint32Array(highs.length / AXES + 1);

    for (let bone = 1; bone < firsts.length; bone += 1) {
        const [x, y, z] = parts.subarray((bone - 1) * AXES, bone * AXES);
        firsts[bone] = at(firsts, bone - 1) + (x ?? 1) * (y ?? 1) * (z ?? 1);
    }

    assert(at(firsts, firsts.length - 1) <= GRID_MOST, 'the grid has too many cells');

    const shares = sizes.map((size, slot) => (size > 0 ? at(parts, slot) / size : 0));

    return { firsts, lows, parts, shares };
}

export function create_balls(count: number, skins: readonly Skin[]): Float32Array {
    assert(count > 0, 'the number of bones is not positive');
    assert(skins.length > 0, 'the list of skins is empty');

    const grid = split(measure(skins, create_grid(count)));
    const { highs, lows } = measure(skins, grid);
    const balls: number[] = [];

    for (let bone = 0; bone < count; bone += 1) {
        const last = at(grid.firsts, bone + 1) * AXES;

        for (let first = at(grid.firsts, bone) * AXES; first < last; first += AXES) {
            if ((highs[first] ?? 0) < (lows[first] ?? 0)) continue;

            const sizes = [0, 1, 2].map((axis) => (
                (at(highs, first + axis) - at(lows, first + axis)) / 2
            ));

            balls.push(...sizes.map((size, axis) => at(lows, first + axis) + size));
            balls.push(Math.hypot(...sizes) + MARGIN, bone);
        }
    }

    assert(balls.length > 0, 'the list of balls is empty');

    return Float32Array.from(balls);
}

export function find_depth(balls: Float32Array, planes: readonly Plane[]): number | null {
    assert(balls.length % BALL_FIELDS === 0, 'the length of the ball data is incorrect');
    assert(planes.length > 0, 'the list of planes is empty');

    const ahead = at(planes, 0);
    let nearest = Infinity;

    for (let first = 0; first < balls.length; first += BALL_FIELDS) {
        const depth = read_level(ahead, balls, first) - (balls[first + AXES] ?? 0);

        if (depth >= nearest) continue;
        if (is_within(balls, first, planes)) nearest = depth;
    }

    if (nearest < Infinity) return Math.max(0, nearest);

    for (const plane of planes) if (is_outside(balls, plane)) return null;

    return 0;
}

export function move_balls(into: Float32Array, balls: Float32Array, poses: Affine): void {
    assert(into !== balls, 'the output is the same array as the input');
    assert(into.length === balls.length, 'the lengths of the input and the output differ');
    assert(poses.length % AFFINE_FIELDS === 0, 'the length of the poses is not a multiple of 12');

    for (let ball = 0; ball < balls.length; ball += BALL_FIELDS) {
        const x = balls[ball] ?? 0;
        const y = balls[ball + 1] ?? 0;
        const z = balls[ball + 2] ?? 0;
        const first = (balls[ball + BALL_BONE] ?? 0) * AFFINE_FIELDS;
        let most = 0;

        for (let axis = 0; axis < AXES; axis += 1) {
            const a = poses[first + axis] ?? 0;
            const b = poses[first + axis + 4] ?? 0;
            const c = poses[first + axis + 8] ?? 0;
            const row = first + axis * 4;
            const moved = (poses[row] ?? 0) * x + (poses[row + 1] ?? 0) * y;
            into[ball + axis] = moved + (poses[row + 2] ?? 0) * z + (poses[row + 3] ?? 0);
            most = Math.max(most, a * a + b * b + c * c);
        }

        into[ball + AXES] = (balls[ball + AXES] ?? 0) * Math.sqrt(most);
    }
}

export function read_planes({ matrix }: View, flip: number): readonly Plane[] {
    assert(matrix.length === 16, 'the view matrix does not have 16 elements');
    assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');

    const [across, above, , ahead] = [0, 1, 2, 3].map((row): Plane => [
        at(matrix, row),
        at(matrix, row + 4) * flip,
        at(matrix, row + 8),
        at(matrix, row + 12),
    ]);

    assert(across !== undefined, 'row 0 of the view matrix is missing');
    assert(above !== undefined, 'row 1 of the view matrix is missing');
    assert(ahead !== undefined, 'row 3 of the view matrix is missing');

    const sides = [[across, 1], [across, -1], [above, 1], [above, -1]] as const;

    return [ahead, ...sides.map(([side, sign]): Plane => {
        const x = ahead[0] + side[0] * sign;
        const y = ahead[1] + side[1] * sign;
        const z = ahead[2] + side[2] * sign;
        const long = Math.sqrt(x * x + y * y + z * z);

        return [x / long, y / long, z / long, (ahead[3] + side[3] * sign) / long];
    })];
}
