import {
    cross,
    distance,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    type Pair,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { create_corners, create_lines, create_skins, Paint, type Level } from './paint';
import type { Gpu, Program, Uniforms } from './gpu';

export const INK_FIELDS = 16;
const RADIUS_FLAT = 40;
const TAPER_NONE: Pair = Object.freeze([1, 1] as const);
const TONES = 8;

export interface InkSize {
    readonly points: number;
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

function read_facing(stroke: InkStroke, place: Vector): Vector {
    assert('eye' in stroke !== 'facing' in stroke, 'a stroke faces an eye or one way');
    assert(is_vector(place), 'a stroke passes through a place');

    return 'eye' in stroke ? normalize(subtract(stroke.eye, place)) : stroke.facing;
}

export class Ink {
    public readonly lines: Float32Array;
    public readonly tones: null = null;
    private readonly paint: Paint;
    private readonly size: InkSize;
    private laid = 0;
    private stale = true;

    constructor(gpu: Gpu, size: InkSize, groups: readonly string[]) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(size.points > 2, 'a stroke has at least three points');
        assert(groups.length > 0, 'ink has at least one group');

        const count = size.points * size.strokes;
        this.size = size;
        this.lines = create_lines(count);

        const strips = Uint32Array.from({ length: size.strokes * 2 }, (_, index) => (
            index % 2 === 0 ? index / 2 * size.points : size.points
        ));
        this.paint = new Paint(gpu, { bones: 1, groups }, {
            corners: create_corners(strips),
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

    public draw_paint(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert('u_view' in values, 'ink is drawn from a view');

        this.paint.draw(program, values);
    }

    public fill(strokes: number): void {
        assert(strokes >= 0, 'the strokes are counted from zero');
        assert(strokes <= this.size.strokes, 'there is no ink left for another stroke');

        this.laid = strokes;
        this.stale = true;
    }

    public lay(
        stroke: InkStroke,
        path: (share: number) => Vector,
        swell?: (share: number) => number,
    ): void {
        assert(stroke.group >= 0, 'the groups are counted from zero');
        assert(Number.isFinite(stroke.seed), 'a stroke has a seed');
        assert(stroke.tone < TONES, 'there is no such tone');
        assert(stroke.width >= 0, 'a stroke is never narrower than nothing');
        assert(typeof path === 'function', 'a stroke follows a path');
        assert(this.laid < this.size.strokes, 'there is no ink left for another stroke');

        const { group, order = 0, seed, taper = TAPER_NONE, tone, width } = stroke;
        const { points } = this.size;
        const places = Array.from({ length: points }, (_, index) => path(index / (points - 1)));
        const first = this.laid * points * INK_FIELDS;
        let along = 0;

        for (const [index, place] of places.entries()) {
            const before = places[Math.max(0, index - 1)] ?? place;
            const after = places[Math.min(points - 1, index + 1)] ?? place;
            const facing = read_facing(stroke, place);
            const path = subtract(after, before);
            const far = length(path);
            const way = far > 0.00001 ? scale(path, 1 / far) : cross(facing, [0, 0, 1]);
            const share = index / (points - 1);
            const fat = swell?.(share) ?? 1;
            along += index > 0 ? distance(before, place) : 0;

            this.lines.set([
                place[0],
                place[1],
                place[2],
                along,
                facing[0],
                facing[1],
                facing[2],
                0,
                way[0],
                way[1],
                way[2],
                width * fat * (taper[0] + (taper[1] - taper[0]) * share),
                RADIUS_FLAT,
                tone + group * TONES,
                seed,
                order,
            ], first + index * INK_FIELDS);
        }

        for (let index = 0; index < points; index += 1) {
            this.lines[first + index * INK_FIELDS + 7] = along;
        }

        this.laid += 1;
        this.stale = true;
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'a group has a name');
        assert(Object.keys(level).length > 0, 'the level changes nothing');

        this.paint.level(group, level);
    }

    public send(): void {
        this.paint.limit(this.laid, this.size.points);

        if (this.laid === 0) return;

        if (this.stale) this.paint.fill_lines(this.lines);

        this.stale = false;
        this.paint.send(this.paint.poses);
    }
}
