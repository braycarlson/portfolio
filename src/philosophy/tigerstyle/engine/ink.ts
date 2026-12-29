import { assert } from '@/assert';
import {
    cross,
    distance,
    normalize,
    subtract,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { create_corners, create_lines, create_skins, Paint, type Level } from './paint';
import type { Gpu, Program, Uniforms } from './gpu';

const COLUMNS = 1;
export const INK_FIELDS = 16;
const RADIUS_FLAT = 40;
const TAPER_NONE: Pair = Object.freeze([1, 1] as const);
const TONES = 8;

export interface InkSize {
    readonly columns?: number;
    readonly points: number;
    readonly points_far?: number;
    readonly strokes: number;
}

interface InkTouch {
    readonly group: number;
    readonly order?: number;
    readonly seed: number;
    readonly taper?: Pair;
    readonly tone: number;
    readonly width: number;
}

export type InkStroke = InkTouch & ({ readonly eye: Vector } | { readonly facing: Vector });

function read_way(before: Vector, after: Vector, facing: Vector): Vector {
    assert(before.length === after.length, 'the sizes of the two positions differ');
    assert(facing.length === 3, 'the facing direction does not have 3 components');

    const x = after[0] - before[0];
    const y = after[1] - before[1];
    const z = after[2] - before[2];
    const far = Math.sqrt(x * x + y * y + z * z);
    assert(Number.isFinite(far), 'the distance between the points is not finite');

    if (far <= 0.00001) return cross(facing, [0, 0, 1]);

    const share = 1 / far;

    return [x * share, y * share, z * share];
}

export class Ink {
    public readonly lines: Float32Array;
    public readonly size: InkSize;
    public readonly tones: null = null;
    private readonly corners: number;
    private readonly corners_far: number;
    private readonly paint: Paint;
    private laid = 0;
    private stale = true;

    constructor(gpu: Gpu, size: InkSize, groups: readonly string[]) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(size.points > 2, 'a stroke has fewer than 3 points');
        assert(groups.length > 0, 'the list of groups is empty');

        const { columns = COLUMNS, points, points_far = points, strokes } = size;
        const count = points * strokes;
        const stride = (points - 1) / (points_far - 1);
        assert(Number.isInteger(stride), 'the stride of the far points is not an integer');

        this.size = size;
        this.lines = create_lines(count);

        const strips = Uint32Array.from({ length: strokes * 2 }, (_, index) => (
            index % 2 === 0 ? index / 2 * points : points
        ));

        const all = new Uint8Array(count).fill(1);
        const some = all.map((_, point) => Number(point % points % stride === 0));
        const widths = new Uint8Array(strokes).fill(columns);
        const corners = create_corners(strips, widths, all);

        const corners_far = stride > 1
            ? create_corners(strips, widths, some)
            : corners.subarray(0, 0);

        this.corners = corners.length / strokes;
        this.corners_far = corners_far.length / strokes;

        this.paint = new Paint(gpu, { bones: 1, groups }, {
            corners,
            corners_far,
            lines: this.lines,
            skins: create_skins(count),
        });

        this.paint.poses.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
    }

    public get painted(): Float32Array {
        return this.lines.subarray(0, this.laid * this.size.points * INK_FIELDS);
    }

    public clear(): void {
        this.laid = 0;
        this.stale = true;
    }

    public draw_paint(program: Program, values: Uniforms, far: boolean): void {
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert('u_view' in values, 'the uniform u_view is missing');

        this.paint.draw(program, values, far && this.corners_far > 0);
    }

    public fill(strokes: number): void {
        assert(strokes >= 0, 'the number of strokes is negative');
        assert(strokes <= this.size.strokes, 'the number of strokes exceeds the capacity');

        this.laid = strokes;
        this.stale = true;
    }

    public lay(
        stroke: InkStroke,
        path: (share: number) => Vector,
        swell?: (share: number) => number,
        grade?: (share: number) => number,
    ): void {
        assert(stroke.group >= 0, 'the group index is negative');
        assert(Number.isFinite(stroke.seed), 'the seed of the stroke is not finite');
        assert(stroke.tone < TONES, 'the tone index is out of range');
        assert(stroke.width >= 0, 'the width of the stroke is negative');
        assert(typeof path === 'function', 'the path of the stroke is not a function');
        assert(this.laid < this.size.strokes, 'the ink has no capacity for another stroke');

        const { group, order = 0, seed, taper = TAPER_NONE, tone, width } = stroke;
        const { lines } = this;
        const { points } = this.size;
        const eye = 'eye' in stroke ? stroke.eye : null;
        const flat = 'facing' in stroke ? stroke.facing : VECTOR_ZERO;
        const last = points - 1;
        const start = this.laid * points * INK_FIELDS;
        let along = 0;
        let place = path(0);
        let before = place;

        for (let index = 0; index < points; index += 1) {
            const after = index < last ? path((index + 1) / last) : place;
            const facing = eye ? normalize(subtract(eye, place)) : flat;
            const way = read_way(before, after, facing);
            const share = index / last;
            const fat = swell ? swell(share) : 1;
            const kind = group + (grade ? grade(share) : 0);
            const first = start + index * INK_FIELDS;
            along += distance(before, place);
            lines[first] = place[0];
            lines[first + 1] = place[1];
            lines[first + 2] = place[2];
            lines[first + 3] = along;
            lines[first + 4] = facing[0];
            lines[first + 5] = facing[1];
            lines[first + 6] = facing[2];
            lines[first + 8] = way[0];
            lines[first + 9] = way[1];
            lines[first + 10] = way[2];
            lines[first + 11] = width * fat * (taper[0] + (taper[1] - taper[0]) * share);
            lines[first + 12] = RADIUS_FLAT;
            lines[first + 13] = tone + kind * TONES;
            lines[first + 14] = seed;
            lines[first + 15] = order;
            before = place;
            place = after;
        }

        for (let index = 0; index < points; index += 1) {
            lines[start + index * INK_FIELDS + 7] = along;
        }

        this.laid += 1;
        this.stale = true;
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'the group name is empty');
        assert(Object.keys(level).length > 0, 'the level has no fields');

        this.paint.level(group, level);
    }

    public send(): void {
        this.paint.limit(this.laid * this.corners, this.laid * this.corners_far);

        if (this.laid === 0) return;

        if (this.stale) this.paint.fill_lines(this.lines, this.laid * this.size.points);

        this.stale = false;
        this.paint.send(this.paint.poses);
    }
}
