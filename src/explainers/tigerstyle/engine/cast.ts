import { smooth } from '@/explainers/engine/easing';
import {
    add,
    at,
    is_vector,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BASIS_STILL, is_basis, rotate, spin, turn, type Basis } from './basis';
import { Paint, type Level, type PaintSource, type PaintTables } from './paint';
import type { Grip, Rig } from './figure';
import type { Gpu, Program, Uniforms } from './gpu';
import type { BodySource } from './mesh';
import type { PackedLists } from './pack';

const FIELDS = 12;
const LINE_FIELDS = 16;
const LINE_KIND = 13;
const LINE_TONES = 8;
const SHIFT_MOST = 40;
const SOFT_SECONDS = 0.34;
const TONE_FIELDS = 24;

export interface CastLayout {
    readonly arrays: PackedLists;
    readonly bones: readonly string[];
    readonly grips?: Readonly<Record<string, Grip>>;
    readonly groups: readonly string[];
    readonly loop: { readonly frames: number; readonly rate: number } | null;
    readonly rigs?: readonly Rig[];
    readonly spots: Readonly<Record<string, CastSpot>>;
}

export interface CastSource {
    readonly body: BodySource;
    readonly frames: Float32Array | null;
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
    readonly count: number;
}

interface Pose {
    readonly shift: Vector;
    readonly turned: Basis;
}

function write_pose(list: Float32Array, first: number, { shift, turned }: Pose): void {
    assert(list.length >= first + FIELDS, 'there is no such bone');
    assert(first >= 0, 'the bones are counted from zero');
    assert(is_vector(shift), 'a bone has a place');
    assert(is_basis(turned), 'a bone has a turn');

    const [x, y, z] = turned;
    list.set([x[0], y[0], z[0], shift[0]], first);
    list.set([x[1], y[1], z[1], shift[1]], first + 4);
    list.set([x[2], y[2], z[2], shift[2]], first + 8);
}

export class Cast {
    public readonly layout: CastLayout;
    private readonly body: Body;
    private readonly gpu: Gpu;
    private readonly locals: Float32Array;
    private readonly loop: Float32Array | null;
    private readonly names: ReadonlyMap<string, number>;
    private readonly paint: Paint;
    private readonly rests: Float32Array;
    private readonly shown: Float32Array;
    private readonly strokes: PaintSource;
    private dyed: readonly number[] | null = null;
    private jumps = false;
    private root: Pose = Object.freeze({ shift: VECTOR_ZERO, turned: BASIS_STILL });
    private soft = 0;

    constructor(gpu: Gpu, layout: CastLayout, source: CastSource) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(layout.bones.length > 0, 'a cast has at least one bone');
        assert(source.strokes.lines.length > 0, 'the cast is empty');

        const { bones, groups } = layout;
        this.gpu = gpu;
        this.layout = layout;
        this.locals = new Float32Array(bones.length * FIELDS);
        this.rests = new Float32Array(bones.length * FIELDS);
        this.shown = new Float32Array(bones.length * FIELDS);
        this.names = new Map(bones.map((name, index) => [name, index]));
        this.loop = source.frames;
        this.body = this.create_body(source.body);
        this.paint = new Paint(gpu, { bones: bones.length, groups }, source.tables);
        this.strokes = source.strokes;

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

    public draw_body(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert('u_view' in values, 'a body is drawn from a view');

        const { gl } = this.gpu;
        this.gpu.use(program, { ...values, u_bones: this.paint.bones });
        gl.bindVertexArray(this.body.array);
        gl.drawElements(gl.TRIANGLES, this.body.count, gl.UNSIGNED_INT, 0);
    }

    public draw_paint(program: Program, values: Uniforms): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert('u_view' in values, 'paint is drawn from a view');

        this.paint.draw(program, values);
    }

    public dye(tones: readonly number[]): void {
        assert(tones.length === TONE_FIELDS, 'a cast is painted in eight tones');

        this.dyed = tones;
    }

    public find(name: string): number {
        assert(name.length > 0, 'a bone has a name');

        const index = this.names.get(name);
        assert(index !== undefined, `the cast has no bone called ${name}`);

        return index;
    }

    public level(group: string, level: Partial<Level>): void {
        assert(group.length > 0, 'a group has a name');
        assert(Object.keys(level).length > 0, 'the level changes nothing');

        this.paint.level(group, level);
    }

    public move(bone: string, turned: Basis, shift: Vector): void {
        assert(bone.length > 0, 'a bone has a name');
        assert(is_basis(turned), 'a bone has a turn');
        assert(is_vector(shift), 'a bone has a place');

        const first = this.find(bone) * FIELDS;
        const { root } = this;
        write_pose(this.locals, first, { shift, turned });
        write_pose(this.paint.poses, first, {
            shift: add(root.shift, rotate(root.turned, shift)),
            turned: turn(root.turned, turned),
        });
    }

    public pin(bone: string, turned: Basis, pivot: Vector, place: Vector): void {
        assert(bone.length > 0, 'a bone has a name');
        assert(is_basis(turned), 'a bone has a turn');
        assert(is_vector(pivot, place), 'a bone turns about a place');

        const [x, y, z] = rotate(turned, pivot);
        this.move(bone, turned, [place[0] - x, place[1] - y, place[2] - z]);
    }

    public put(place: Vector, degrees: number): void {
        assert(is_vector(place), 'a cast stands somewhere');
        assert(Number.isFinite(degrees), 'a cast faces somewhere');

        this.root = { shift: place, turned: spin(VECTOR_UP, degrees) };
    }

    public read_grip(name: string): Grip {
        assert(name.length > 0, 'a grip has a name');

        const grip = this.layout.grips?.[name];
        assert(grip !== undefined, `the cast has no grip called ${name}`);

        return grip;
    }

    public read_drawn(name: string): Vector {
        assert(name.length > 0, 'a spot has a name');

        const first = this.find(this.find_spot(name).bone) * FIELDS;
        const place = this.read_rest(name);

        return [
            this.read_row(first, place),
            this.read_row(first + 4, place),
            this.read_row(first + 8, place),
        ];
    }

    public read_rest(name: string): Vector {
        assert(name.length > 0, 'a spot has a name');

        const [x = 0, y = 0, z = 0] = this.find_spot(name).place;

        return [x, y, z];
    }

    public read_spot(name: string): Vector {
        assert(name.length > 0, 'a spot has a name');

        const { shift, turned } = this.read(this.find_spot(name).bone);

        return this.locate(add(rotate(turned, this.read_rest(name)), shift));
    }

    public locate(place: Vector): Vector {
        assert(is_vector(place), 'a place is somewhere');

        return add(this.root.shift, rotate(this.root.turned, place));
    }

    public read(bone: string): Pose {
        assert(bone.length > 0, 'a bone has a name');

        const first = this.find(bone) * FIELDS;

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
        assert(group.length > 0, 'a group has a name');

        const index = this.layout.groups.indexOf(group);
        assert(index >= 0, `there is no paint called ${group}`);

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

    public sample(time: number): void {
        assert(Number.isFinite(time), 'the time is not a number');
        assert(this.loop !== null, 'the cast has no loop to play');
        assert(this.layout.loop !== null, 'the cast has no loop to play');

        const { frames, rate } = this.layout.loop;
        const long = frames / rate;
        const spot = ((time % long) + long) % long * rate;
        const frame = Math.floor(spot) % frames;
        const size = this.loop.length / frames;
        const from = frame * size;
        const to = (frame + 1) % frames * size;
        const share = spot % 1;

        for (let index = 0; index < size; index += 1) {
            const start = at(this.loop, from + index);
            const value = start + (at(this.loop, to + index) - start) * share;
            this.locals[index] = value;
            this.paint.poses[index] = value;
        }
    }

    public send(): void {
        this.paint.send(this.shown);
    }

    public settle(spent: number): void {
        assert(spent >= 0, 'time ran backwards');

        const { poses } = this.paint;

        if (this.jumps) this.rest();

        this.jumps = false;
        this.soft = Math.max(0, this.soft - spent / SOFT_SECONDS);
        this.shown.set(poses);

        if (this.soft === 0) return;

        const share = smooth(0, 1, this.soft);

        for (let index = 0; index < poses.length; index += 1) {
            this.shown[index] = at(poses, index) + at(this.rests, index) * share;
        }
    }

    public soften(): void {
        this.jumps = true;
    }

    private create_body({ bones, corners, facings, places, weights }: BodySource): Body {
        assert(bones.length === weights.length, 'every bone of a body has a weight');
        assert(corners.length % 3 === 0, 'a triangle has three corners');
        assert(facings.length === places.length, 'every place of a body faces somewhere');

        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        this.fill_slot(0, 3, places);
        this.fill_slot(1, 3, facings);
        this.fill_slot(2, 4, bones);
        this.fill_slot(3, 4, weights);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        return { array, count: corners.length };
    }

    private fill_slot(slot: number, size: number, values: Float32Array | Uint8Array): void {
        assert(slot >= 0, 'the slots are counted from zero');
        assert(size > 0, 'a slot holds at least one number');
        assert(values.length % size === 0, 'the slot is missing values');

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
        assert(name.length > 0, 'a spot has a name');

        const spot = this.layout.spots[name];
        assert(spot !== undefined, `the cast has no spot called ${name}`);

        return spot;
    }

    private read_column(first: number): Vector {
        assert(first >= 0, 'the bones are counted from zero');

        const { locals } = this;

        return [at(locals, first), at(locals, first + 4), at(locals, first + 8)];
    }

    private read_row(first: number, place: Vector): number {
        assert(first >= 0, 'the bones are counted from zero');
        assert(is_vector(place), 'a spot is somewhere');

        const share = smooth(0, 1, this.soft);
        let sum = 0;

        for (const [field, size] of [...place, 1].entries()) {
            const index = first + field;
            const eased = at(this.paint.poses, index) + at(this.rests, index) * share;
            sum += size * (this.jumps ? at(this.shown, index) : eased);
        }

        assert(Number.isFinite(sum), 'a bone is nowhere');

        return sum;
    }

    private rest(): void {
        const { poses } = this.paint;
        this.soft = 1;

        for (let first = 0; first < poses.length; first += FIELDS) {
            const shifts = [3, 7, 11].map((field) => (
                Math.abs(at(this.shown, first + field) - at(poses, first + field))
            ));
            const near = Math.max(...shifts) < SHIFT_MOST;

            for (let field = first; field < first + FIELDS; field += 1) {
                this.rests[field] = near ? at(this.shown, field) - at(poses, field) : 0;
            }
        }
    }
}
