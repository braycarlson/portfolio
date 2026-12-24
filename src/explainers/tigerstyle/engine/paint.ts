import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Gpu, Program, TargetSize, Texture, Uniforms } from './gpu';

const COLUMNS = 7;
const CORNERS = 6;
const FIELDS = 16;
const FIELD_ORDER = Object.freeze([0, 1, 2, 9, 3, 4, 5, 10, 6, 7, 8, 11, 12, 13, 14, 15] as const);
const GROUPS_MAX = 64;
const ROW = 512;
const SKIN_FIELDS = 8;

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
    readonly lines: Float32Array;
    readonly strips: Uint32Array;
    readonly weights: Float32Array;
}

export interface PaintTables {
    readonly corners: Uint32Array;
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
    assert(points > 0, 'there is no paint');
    assert(Number.isInteger(points), 'the points are counted');

    return new Float32Array(ROW * Math.ceil(points / ROW) * FIELDS);
}

export function create_skins(points: number): Float32Array {
    assert(points > 0, 'there is no paint');
    assert(Number.isInteger(points), 'the points are counted');

    const skins = new Float32Array(ROW * Math.ceil(points / ROW) * SKIN_FIELDS);

    for (let first = 0; first < skins.length; first += SKIN_FIELDS) skins[first + 4] = 1;

    return skins;
}

export function create_tables({ bones, lines, strips, weights }: PaintSource): PaintTables {
    assert(lines.length > 0, 'there is no paint');
    assert(lines.length % FIELDS === 0, 'a point of a stroke is missing values');
    assert(bones.length === weights.length, 'every bone of a stroke has a weight');
    assert(strips.length > 0, 'the paint has no strokes');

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

    return { corners: create_corners(strips), lines: packed, skins };
}

export function create_corners(strips: Uint32Array): Uint32Array {
    assert(strips.length % 2 === 0, 'a strip has a first point and a count');

    const points = strips.reduce((sum, value, index) => sum + (index % 2 ? value - 1 : 0), 0);
    const corners = new Uint32Array(points * (COLUMNS - 1) * CORNERS);
    let next = 0;

    for (let index = 0; index < strips.length; index += 2) {
        const first = at(strips, index);
        const last = first + at(strips, index + 1) - 1;

        for (let point = first; point < last; point += 1) {
            for (let column = 0; column < COLUMNS - 1; column += 1) {
                const a = point * COLUMNS + column;
                const b = a + COLUMNS;
                corners[next] = a;
                corners[next + 1] = a + 1;
                corners[next + 2] = b;
                corners[next + 3] = a + 1;
                corners[next + 4] = b + 1;
                corners[next + 5] = b;
                next += CORNERS;
            }
        }
    }

    return corners;
}

export class Paint {
    public readonly bones: Texture;
    public readonly poses: Float32Array;
    private readonly array: WebGLVertexArrayObject;
    private readonly gpu: Gpu;
    private readonly groups: Texture;
    private readonly levels = new Float32Array(GROUPS_MAX * SKIN_FIELDS);
    private readonly lines: Texture;
    private readonly names: ReadonlyMap<string, number>;
    private readonly size: TargetSize;
    private readonly skins: Texture;
    private count = 0;

    constructor(gpu: Gpu, { bones, groups }: PaintSize, tables: PaintTables) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(bones > 0, 'paint sits on at least one bone');
        assert(groups.length <= GROUPS_MAX, 'the paint has too many groups');
        assert(tables.lines.length % (ROW * FIELDS) === 0, 'the paint is sent in whole rows');

        const { gl } = gpu;
        const { corners, lines, skins } = tables;
        const height = lines.length / ROW / FIELDS;
        this.array = gl.createVertexArray();
        this.bones = gpu.create_table({ height: 1, width: bones * 3 });
        this.count = corners.length;
        this.gpu = gpu;
        this.groups = gpu.create_table({ height: 2, width: GROUPS_MAX });
        this.lines = gpu.create_table({ height, width: ROW * 4 });
        this.names = new Map(groups.map((name, index) => [name, index]));
        this.poses = new Float32Array(bones * 12);
        this.size = { height: 1, width: bones * 3 };
        this.skins = gpu.create_table({ height, width: ROW * 2 });
        gpu.fill_table(this.lines, { height, width: ROW * 4 }, lines);
        gpu.fill_table(this.skins, { height, width: ROW * 2 }, skins);
        gl.bindVertexArray(this.array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        for (const name of groups) this.level(name, LEVEL_START);
    }

    public draw(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert('u_view' in values, 'paint is drawn from a view');

        if (this.count === 0) return;

        const { gl } = this.gpu;

        this.gpu.use(program, {
            ...values,
            u_bones: this.bones,
            u_groups: this.groups,
            u_lines: this.lines,
            u_skins: this.skins,
        });
        gl.bindVertexArray(this.array);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    }

    public fill_lines(lines: Float32Array): void {
        assert(lines.length > 0, 'there is no paint to change');
        assert(lines.length % (ROW * FIELDS) === 0, 'the paint is sent in whole rows');

        const height = lines.length / ROW / FIELDS;
        this.gpu.fill_table(this.lines, { height, width: ROW * 4 }, lines);
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'a group has a name');
        assert(Object.keys(level).length > 0, 'the level changes nothing');

        const index = this.names.get(group);
        assert(index !== undefined, `there is no paint called ${group}`);

        for (const [place, field] of LEVEL_FIELDS.entries()) {
            const value = level[field];

            if (value === undefined) continue;

            const row = place < 4 ? 0 : GROUPS_MAX * 4;
            this.levels[row + index * 4 + place % 4] = value;
        }
    }

    public limit(strokes: number, points: number): void {
        assert(strokes >= 0, 'the strokes are counted from zero');
        assert(points > 1, 'a stroke has at least two points');

        this.count = strokes * (points - 1) * (COLUMNS - 1) * CORNERS;
    }

    public send(poses: Float32Array): void {
        assert(poses.length === this.poses.length, 'every bone has a pose');
        assert(poses.some((value) => value !== 0), 'the bones were never placed');

        this.gpu.fill_table(this.bones, this.size, poses);
        this.gpu.fill_table(this.groups, { height: 2, width: GROUPS_MAX }, this.levels);
    }
}
