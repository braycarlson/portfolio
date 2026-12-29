import { assert } from '@/assert';
import { is_sent } from '@/philosophy/engine/uniforms';
import { at } from '@/philosophy/engine/vector';
import type { Gpu, Program, TargetSize, Texture, Uniforms } from './gpu';
import type { Span } from './trail';

const COLUMNS = Object.freeze([1, 2, 3] as const);
const COLUMNS_MOST = 6;
const CORNERS = 6;
const FIELDS = 16;
const FIELD_RADIUS = 12;
const FIELD_ORDER = Object.freeze([0, 1, 2, 9, 3, 4, 5, 10, 6, 7, 8, 11, 12, 13, 14, 15] as const);
const GROUPS_MAX = 64;
const ROW = 512;
const SINK_MOST = 0.004;
const SKIN_FIELDS = 8;
const TURN_MOST = 0.2;

export const FIELD_WIDTH = 11;

export interface Level {
    readonly cover: number;
    readonly even: number;
    readonly gone: number;
    readonly grown: number;
    readonly light: number;
    readonly slide: number;
    readonly swing: number;
    readonly wide: number;
}

export interface PaintSize {
    readonly bones: number;
    readonly groups: readonly string[];
}

export interface PaintSource {
    readonly bones: Uint8Array;
    readonly far: Uint8Array;
    readonly lines: Float32Array;
    readonly strips: Uint32Array;
    readonly weights: Float32Array;
}

export interface PaintTables {
    readonly corners: Uint32Array;
    readonly corners_far: Uint32Array;
    readonly lines: Float32Array;
    readonly skins: Float32Array;
}

const LEVEL_FIELDS = Object.freeze([
    'light',
    'grown',
    'gone',
    'slide',
    'swing',
    'wide',
    'cover',
    'even',
] as const);

const LEVEL_START: Level = Object.freeze({
    cover: 1,
    even: 0,
    gone: 0,
    grown: 1,
    light: 1,
    slide: 0,
    swing: 0,
    wide: 1,
});

export function create_lines(points: number): Float32Array {
    assert(points > 0, 'the number of points is not positive');
    assert(Number.isInteger(points), 'the number of points is not an integer');

    return new Float32Array(ROW * Math.ceil(points / ROW) * FIELDS);
}

export function create_skins(points: number): Float32Array {
    assert(points > 0, 'the number of points is not positive');
    assert(Number.isInteger(points), 'the number of points is not an integer');

    const skins = new Float32Array(ROW * Math.ceil(points / ROW) * SKIN_FIELDS);

    for (let first = 0; first < skins.length; first += SKIN_FIELDS) skins[first + 4] = 1;

    return skins;
}

export function create_tables({ bones, far, lines, strips, weights }: PaintSource): PaintTables {
    assert(lines.length > 0, 'the strokes have no points');
    assert(lines.length % FIELDS === 0, 'the length of the point data is not a multiple of 16');
    assert(bones.length === weights.length, 'the numbers of bone indices and weights differ');
    assert(far.length === lines.length / FIELDS, 'the number of far flags is incorrect');
    assert(strips.length > 0, 'the list of strips is empty');

    const packed = create_lines(lines.length / FIELDS);
    const skins = create_skins(lines.length / FIELDS);

    for (let first = 0; first < lines.length; first += FIELDS) {
        for (let field = 0; field < FIELDS; field += 1) {
            packed[first + field] = lines[first + (FIELD_ORDER[field] ?? 0)] ?? 0;
        }
    }

    for (let slot = 0; slot < bones.length; slot += 1) {
        const place = slot * 2 - slot % 4;
        skins[place] = bones[slot] ?? 0;
        skins[place + 4] = weights[slot] ?? 0;
    }

    const all = new Uint8Array(far.length).fill(1);
    const columns = read_columns(strips, lines);
    const columns_far = columns.map((_, strip) => at(far, at(strips, strip * 2)));

    return {
        corners: create_corners(strips, columns, all),
        corners_far: create_corners(strips, columns_far, far),
        lines: packed,
        skins,
    };
}

export function count_columns(wide: number, radius: number): number {
    assert(wide >= 0, 'the width of the stroke is negative');
    assert(radius > 0, 'the curvature radius is not positive');

    for (const count of COLUMNS) {
        const sink = wide * wide / (8 * radius * count * count);
        const turn = wide / (2 * radius * count);

        if (Math.max(sink / SINK_MOST, turn / TURN_MOST) <= 1) return count;
    }

    return COLUMNS_MOST;
}

export function create_corners(
    strips: Uint32Array,
    columns: Uint8Array,
    kept: Uint8Array,
): Uint32Array {
    assert(strips.length % 2 === 0, 'the length of the strip data is odd');
    assert(columns.length === strips.length / 2, 'the numbers of column counts and strips differ');
    assert(kept.length > 0, 'the list of point flags is empty');

    const rows = Array.from(columns, (_, strip) => read_points(strips, strip, kept));

    const pieces = rows.reduce((sum, { length }, strip) => (
        sum + at(columns, strip) * (length - 1)
    ), 0);

    const corners = new Uint32Array(pieces * CORNERS);
    let next = 0;

    for (const [strip, points] of rows.entries()) {
        const wide = COLUMNS_MOST / at(columns, strip);

        for (let piece = 1; piece < points.length; piece += 1) {
            const above = at(points, piece - 1) * (COLUMNS_MOST + 1);
            const below = at(points, piece) * (COLUMNS_MOST + 1);

            for (let column = 0; column < COLUMNS_MOST; column += wide) {
                corners[next] = above + column;
                corners[next + 1] = above + column + wide;
                corners[next + 2] = below + column;
                corners[next + 3] = above + column + wide;
                corners[next + 4] = below + column + wide;
                corners[next + 5] = below + column;
                next += CORNERS;
            }
        }
    }

    assert(next === corners.length, 'the number of written indices is incorrect');

    return corners;
}

function read_columns(strips: Uint32Array, lines: Float32Array): Uint8Array {
    assert(strips.length % 2 === 0, 'the length of the strip data is odd');
    assert(lines.length % FIELDS === 0, 'the length of the point data is not a multiple of 16');

    const columns = new Uint8Array(strips.length / 2);

    for (let strip = 0; strip < columns.length; strip += 1) {
        const first = at(strips, strip * 2);
        const last = first + at(strips, strip * 2 + 1);
        let most = 1;

        for (let point = first; point < last; point += 1) {
            const wide = at(lines, point * FIELDS + FIELD_WIDTH);
            most = Math.max(most, count_columns(wide, at(lines, point * FIELDS + FIELD_RADIUS)));
        }

        columns[strip] = most;
    }

    return columns;
}

function read_points(strips: Uint32Array, strip: number, kept: Uint8Array): readonly number[] {
    assert(strip >= 0, 'the strip index is negative');
    assert(strip * 2 + 1 < strips.length, 'the strip index is out of range');
    assert(kept.length > at(strips, strip * 2), 'the first point of the strip is out of range');

    const first = at(strips, strip * 2);
    const points = Array.from({ length: at(strips, strip * 2 + 1) }, (_, row) => first + row);

    return points.filter((point) => at(kept, point) > 0);
}

export class Paint {
    public readonly bones: Texture;
    public readonly poses: Float32Array;
    private readonly array: WebGLVertexArrayObject;
    private readonly gpu: Gpu;
    private readonly groups: Texture;
    private readonly levels = new Float32Array(GROUPS_MAX * SKIN_FIELDS);
    private readonly levels_sent = new Float32Array(GROUPS_MAX * SKIN_FIELDS);
    private readonly lines: Texture;
    private readonly names: ReadonlyMap<string, number>;
    private readonly poses_sent: Float32Array;
    private readonly size: TargetSize;
    private readonly skins: Texture;
    private far: Span;
    private near: Span;

    constructor(gpu: Gpu, { bones, groups }: PaintSize, tables: PaintTables) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(bones > 0, 'the number of bones is not positive');
        assert(groups.length <= GROUPS_MAX, 'the paint has too many groups');
        assert(tables.lines.length % (ROW * FIELDS) === 0, 'the last table row is not full');

        const { gl } = gpu;
        const { corners, corners_far, lines, skins } = tables;
        const height = lines.length / ROW / FIELDS;
        this.array = gl.createVertexArray();
        this.bones = gpu.create_table({ height: 1, width: bones * 3 });
        this.gpu = gpu;
        this.groups = gpu.create_table({ height: 2, width: GROUPS_MAX });
        this.lines = gpu.create_table({ height, width: ROW * 4 });
        this.names = new Map(groups.map((name, index) => [name, index]));
        this.poses = new Float32Array(bones * 12);
        this.poses_sent = new Float32Array(bones * 12);
        this.size = { height: 1, width: bones * 3 };
        this.skins = gpu.create_table({ height, width: ROW * 2 });
        gpu.fill_table(this.lines, { height, width: ROW * 4 }, lines);
        gpu.fill_table(this.skins, { height, width: ROW * 2 }, skins);
        gl.bindVertexArray(this.array);

        const spans = gpu.fill_corners([corners, corners_far]);
        this.far = at(spans, 1);
        this.near = at(spans, 0);
        gl.bindVertexArray(null);

        for (const name of groups) this.level(name, LEVEL_START);
    }

    public draw(program: Program, values: Uniforms, far: boolean): void {
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert('u_view' in values, 'the uniform u_view is missing');

        const { count, first } = far ? this.far : this.near;

        if (count === 0) return;

        const { gl } = this.gpu;

        this.gpu.use(program, {
            ...values,
            u_bones: this.bones,
            u_groups: this.groups,
            u_lines: this.lines,
            u_skins: this.skins,
        });
        gl.bindVertexArray(this.array);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first);
    }

    public fill_lines(lines: Float32Array, points: number): void {
        assert(points > 0, 'the number of points is not positive');
        assert(lines.length >= points * FIELDS, 'the point data is too short');
        assert(lines.length % (ROW * FIELDS) === 0, 'the last table row is not full');

        const height = Math.ceil(points / ROW);
        this.gpu.fill_table(this.lines, { height, width: ROW * 4 }, lines);
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'the group name is empty');
        assert(Object.keys(level).length > 0, 'the level has no fields');

        const index = this.names.get(group);
        assert(index !== undefined, `the paint has no group called ${group}`);

        for (const [place, field] of LEVEL_FIELDS.entries()) {
            const value = level[field];

            if (value === undefined) continue;

            const row = place < 4 ? 0 : GROUPS_MAX * 4;
            this.levels[row + index * 4 + place % 4] = value;
        }
    }

    public limit(near: number, far: number): void {
        assert(Math.min(near, far) >= 0, 'the near or far index count is negative');
        assert(near % CORNERS === 0, 'the near index count is not a multiple of 6');
        assert(far % CORNERS === 0, 'the far index count is not a multiple of 6');

        this.far = { count: far, first: this.far.first };
        this.near = { count: near, first: this.near.first };
    }

    public send(poses: Float32Array): void {
        assert(poses.length === this.poses.length, 'the length of the pose data is incorrect');
        assert(poses.some((value) => value !== 0), 'all values of the pose data are zero');

        if (!is_sent(this.poses_sent, poses)) {
            this.poses_sent.set(poses);
            this.gpu.fill_table(this.bones, this.size, poses);
        }

        if (!is_sent(this.levels_sent, this.levels)) {
            this.levels_sent.set(this.levels);
            this.gpu.fill_table(this.groups, { height: 2, width: GROUPS_MAX }, this.levels);
        }
    }
}
