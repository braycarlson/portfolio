import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    is_vector,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import {
    AFFINE_FIELDS,
    chain,
    create_affine,
    is_affine,
    move_pivot,
    write_affine,
    type Affine,
} from './affine';
import { BASIS_STILL, is_basis, rotate, spin, type Basis } from './basis';
import { find_depth, move_balls, type Plane } from './bounds';
import { Paint, type Level, type PaintSource, type PaintTables } from './paint';
import type { Grip, Rig } from './figure';
import type { Gpu, Program, Uniforms } from './gpu';
import type { PackedLists } from './pack';
import type { Span } from './trail';

const CORNERS_MOST = 65_535;
const LINE_FIELDS = 16;
const LINE_KIND = 13;
const LINE_TONES = 8;
const SHIFT_MOST = 40;
const SOFT_SECONDS = 0.34;
const TONE_FIELDS = 24;

export interface BodySource {
    readonly bones: Uint8Array;
    readonly corners: Uint16Array;
    readonly corners_far: Uint16Array;
    readonly facings: Float32Array;
    readonly places: Float32Array;
    readonly weights: Float32Array;
}

export interface CastLayout {
    readonly arrays: PackedLists;
    readonly bones: readonly string[];
    readonly grips?: Readonly<Record<string, Grip>>;
    readonly groups: readonly string[];
    readonly rigs?: readonly Rig[];
    readonly spots: Readonly<Record<string, CastSpot>>;
}

export interface CastSource {
    readonly balls: Float32Array;
    readonly body: BodySource;
    readonly strokes: PaintSource;
    readonly tables: PaintTables;
}

export interface CastSpot {
    readonly bone: string;
    readonly place: readonly number[];
}

export interface CastStroke {
    readonly bones: Uint8Array;
    readonly lines: Float32Array;
    readonly weights: Float32Array;
}

interface Body {
    readonly array: WebGLVertexArrayObject;
    readonly far: Span;
    readonly near: Span;
}

interface Pose {
    readonly shift: Vector;
    readonly turned: Basis;
}

interface Slot {
    readonly local: Float32Array;
    readonly posed: Float32Array;
}

export class Cast {
    public readonly layout: CastLayout;
    private readonly balls: Float32Array;
    private readonly body: Body;
    private readonly frame = create_affine();
    private readonly gpu: Gpu;
    private readonly held = create_affine();
    private readonly locals: Float32Array;
    private readonly names: ReadonlyMap<string, number>;
    private readonly paint: Paint;
    private readonly rests: Float32Array;
    private readonly shown: Float32Array;
    private readonly slots: readonly Slot[];
    private readonly spread: Float32Array;
    private readonly strokes: PaintSource;
    private dyed: readonly number[] | null = null;
    private jumps = false;
    private root: Pose = Object.freeze({ shift: VECTOR_ZERO, turned: BASIS_STILL });
    private soft = 0;

    constructor(gpu: Gpu, layout: CastLayout, source: CastSource) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(layout.bones.length > 0, 'the list of bones is empty');
        assert(source.strokes.lines.length > 0, 'the strokes have no points');

        const { bones, groups } = layout;
        this.gpu = gpu;
        this.layout = layout;
        this.locals = new Float32Array(bones.length * AFFINE_FIELDS);
        this.rests = new Float32Array(bones.length * AFFINE_FIELDS);
        this.shown = new Float32Array(bones.length * AFFINE_FIELDS);
        this.names = new Map(bones.map((name, index) => [name, index]));
        this.balls = source.balls;
        this.spread = new Float32Array(source.balls.length);
        this.body = this.create_body(source.body);
        this.paint = new Paint(gpu, { bones: bones.length, groups }, source.tables);
        this.strokes = source.strokes;

        this.slots = bones.map((_, index) => {
            const [first, last] = [index * AFFINE_FIELDS, (index + 1) * AFFINE_FIELDS];

            return {
                local: this.locals.subarray(first, last),
                posed: this.paint.poses.subarray(first, last),
            };
        });

        for (const name of bones) this.move(name, BASIS_STILL, VECTOR_ZERO);
    }

    public get poses(): Float32Array {
        return this.paint.poses;
    }

    public get tones(): readonly number[] | null {
        return this.dyed;
    }

    public clear(): void {
        this.jumps = false;
        this.soft = 0;
    }

    public draw_body(program: Program, values: Uniforms, far: boolean): void {
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert('u_view' in values, 'the uniform u_view is missing');

        const { gl } = this.gpu;
        const { count, first } = far ? this.body.far : this.body.near;

        if (count === 0) return;

        this.gpu.use(program, { ...values, u_bones: this.paint.bones });
        gl.bindVertexArray(this.body.array);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first);
    }

    public draw_paint(program: Program, values: Uniforms, far: boolean): void {
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert('u_view' in values, 'the uniform u_view is missing');

        this.paint.draw(program, values, far);
    }

    public dye(tones: readonly number[]): void {
        assert(tones.length === TONE_FIELDS, 'the list of tones does not have 24 values');

        this.dyed = tones;
    }

    public find(name: string): number {
        assert(name.length > 0, 'the bone name is empty');

        const index = this.names.get(name);
        assert(index !== undefined, `the cast has no bone called ${name}`);

        return index;
    }

    public find_depth(planes: readonly Plane[]): number | null {
        assert(planes.length > 0, 'the list of planes is empty');

        return find_depth(this.spread, planes);
    }

    public hang(bone: number, pose: Affine, pivot: Vector): void {
        assert(bone < this.slots.length, 'the bone index is out of range');
        assert(pivot.length === 3, 'the pivot does not have 3 coordinates');
        assert(pose.length === AFFINE_FIELDS, 'the pose matrix does not have 12 elements');

        move_pivot(this.held, pose, pivot);
        this.place(bone);
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'the group name is empty');
        assert(Object.keys(level).length > 0, 'the level has no fields');

        this.paint.level(group, level);
    }

    public move(bone: string, turned: Basis, shift: Vector): void {
        assert(bone.length > 0, 'the bone name is empty');
        assert(is_basis(turned), 'the rotation is not a valid basis');
        assert(is_vector(shift), 'the translation is not a valid vector');

        write_affine(this.held, turned, shift);
        this.place(this.find(bone));
    }

    public pin(bone: string, turned: Basis, pivot: Vector, place: Vector): void {
        assert(bone.length > 0, 'the bone name is empty');
        assert(is_basis(turned), 'the rotation is not a valid basis');
        assert(is_vector(pivot, place), 'the pivot or the position is not a valid vector');

        const [x, y, z] = rotate(turned, pivot);
        this.move(bone, turned, [place[0] - x, place[1] - y, place[2] - z]);
    }

    public put(place: Vector, degrees: number): void {
        assert(is_vector(place), 'the position of the cast is not a valid vector');
        assert(Number.isFinite(degrees), 'the rotation angle of the cast is not finite');

        this.root = { shift: place, turned: spin(VECTOR_UP, degrees) };
        write_affine(this.frame, this.root.turned, place);
    }

    public read_grip(name: string): Grip {
        assert(name.length > 0, 'the grip name is empty');

        const grip = this.layout.grips?.[name];
        assert(grip !== undefined, `the cast has no grip called ${name}`);

        return grip;
    }

    public read_drawn(name: string): Vector {
        assert(name.length > 0, 'the spot name is empty');

        const first = this.find(this.find_spot(name).bone) * AFFINE_FIELDS;
        const place = this.read_rest(name);

        return [
            this.read_row(first, place),
            this.read_row(first + 4, place),
            this.read_row(first + 8, place),
        ];
    }

    public read_rest(name: string): Vector {
        assert(name.length > 0, 'the spot name is empty');

        const [x = 0, y = 0, z = 0] = this.find_spot(name).place;

        return [x, y, z];
    }

    public read_spot(name: string): Vector {
        assert(name.length > 0, 'the spot name is empty');

        const { shift, turned } = this.read(this.find_spot(name).bone);

        return this.locate(add(rotate(turned, this.read_rest(name)), shift));
    }

    public locate(place: Vector): Vector {
        assert(is_vector(place), 'the position is not a valid vector');

        return add(this.root.shift, rotate(this.root.turned, place));
    }

    public read(bone: string): Pose {
        assert(bone.length > 0, 'the bone name is empty');

        const first = this.find(bone) * AFFINE_FIELDS;

        return {
            shift: this.read_column(first + 3),
            turned: [
                this.read_column(first),
                this.read_column(first + 1),
                this.read_column(first + 2),
            ],
        };
    }

    public read_strokes(group: string): readonly CastStroke[] {
        assert(group.length > 0, 'the group name is empty');

        const index = this.layout.groups.indexOf(group);
        assert(index >= 0, `the cast has no group called ${group}`);

        const { bones, lines, strips, weights } = this.strokes;
        const found: CastStroke[] = [];

        for (let strip = 0; strip < strips.length; strip += 2) {
            const first = at(strips, strip);
            const last = first + at(strips, strip + 1);
            const kind = at(lines, first * LINE_FIELDS + LINE_KIND);

            if (Math.floor(kind / LINE_TONES) !== index) continue;

            found.push({
                bones: bones.subarray(first * 4, last * 4),
                lines: lines.subarray(first * LINE_FIELDS, last * LINE_FIELDS),
                weights: weights.subarray(first * 4, last * 4),
            });
        }

        return found;
    }

    public send(): void {
        this.paint.send(this.shown);
    }

    public settle(spent: number): void {
        assert(spent >= 0, 'the elapsed time is negative');

        const { poses } = this.paint;

        if (this.jumps) this.rest();

        this.jumps = false;
        this.soft = Math.max(0, this.soft - spent / SOFT_SECONDS);
        this.shown.set(poses);

        const share = smooth(0, 1, this.soft);
        const count = this.soft > 0 ? poses.length : 0;

        for (let index = 0; index < count; index += 1) {
            this.shown[index] = at(poses, index) + at(this.rests, index) * share;
        }

        move_balls(this.spread, this.balls, this.shown);
    }

    public soften(): void {
        this.jumps = true;
    }

    private create_body(source: BodySource): Body {
        assert(source.bones.length === source.weights.length, 'the bone and weight counts differ');
        assert(source.facings.length === source.places.length, 'the count of normals is incorrect');

        const { bones, corners, corners_far, facings, places, weights } = source;
        assert(places.length < CORNERS_MOST * 3, 'the body has too many vertices');

        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        this.fill_slot(0, 3, places);
        this.fill_slot(1, 3, facings);
        this.fill_slot(2, 4, bones);
        this.fill_slot(3, 4, weights);

        const spans = this.gpu.fill_corners([corners, corners_far]);
        gl.bindVertexArray(null);

        return { array, far: at(spans, 1), near: at(spans, 0) };
    }

    private fill_slot(slot: number, size: number, values: Float32Array | Uint8Array): void {
        assert(slot >= 0, 'the attribute index is negative');
        assert(size > 0, 'the attribute size is not positive');
        assert(values.length % size === 0, 'the number of values is not a multiple of the size');

        const { gl } = this.gpu;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, values as Float32Array<ArrayBuffer>, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(slot);

        if (values instanceof Uint8Array) {
            gl.vertexAttribIPointer(slot, size, gl.UNSIGNED_BYTE, 0, 0);
        } else {
            gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
        }
    }

    private find_spot(name: string): CastSpot {
        assert(name.length > 0, 'the spot name is empty');

        const spot = this.layout.spots[name];
        assert(spot !== undefined, `the cast has no spot called ${name}`);

        return spot;
    }

    private place(bone: number): void {
        assert(bone >= 0, 'the bone index is negative');
        assert(is_affine(this.held), 'the pose of the bone is not finite');

        const { held } = this;
        const { local, posed } = at(this.slots, bone);
        chain(posed, this.frame, held);

        for (let field = 0; field < AFFINE_FIELDS; field += 1) local[field] = held[field] ?? 0;
    }

    private read_column(first: number): Vector {
        assert(first >= 0, 'the offset into the pose data is negative');

        const { locals } = this;

        return [at(locals, first), at(locals, first + 4), at(locals, first + 8)];
    }

    private read_row(first: number, place: Vector): number {
        assert(first >= 0, 'the offset into the pose data is negative');
        assert(is_vector(place), 'the position of the spot is not a valid vector');

        const share = smooth(0, 1, this.soft);
        let sum = 0;

        for (const [field, size] of [...place, 1].entries()) {
            const index = first + field;
            const eased = at(this.paint.poses, index) + at(this.rests, index) * share;
            sum += size * (this.jumps ? at(this.shown, index) : eased);
        }

        assert(Number.isFinite(sum), 'the coordinate of the spot is not finite');

        return sum;
    }

    private rest(): void {
        const { poses } = this.paint;
        this.soft = 1;

        for (let first = 0; first < poses.length; first += AFFINE_FIELDS) {
            const shifts = [3, 7, 11].map((field) => (
                Math.abs(at(this.shown, first + field) - at(poses, first + field))
            ));
            const near = Math.max(...shifts) < SHIFT_MOST;

            for (let field = first; field < first + AFFINE_FIELDS; field += 1) {
                this.rests[field] = near ? at(this.shown, field) - at(poses, field) : 0;
            }
        }
    }
}
