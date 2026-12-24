import { create_random } from '@/explainers/engine/random';
import { at, type Pair, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { INK_FIELDS, type Ink } from '../../engine/ink';
import type { Cast, CastStroke } from '../../engine/cast';

const BENDS = 18;
const COIL_HIGH = 4;
const FLOOR = 0.06;
const FRAME = 1 / 60;
const FRAMES_MOST = 4;
const GRAVITY = 64;
const GRIP = 13;
const LINKS = 19;
const NODES = 20;
const POSE_FIELDS = 12;
const ROUNDS = 6;
const SETTLED = 6;
const STILL = 0.001;
const TONES = 8;

export const SHED_POINTS = NODES * 2 - 1;
export const SHED_GROUPS = Object.freeze(['shed'] as const);

export interface Fall {
    readonly bend: number;
    readonly coil: number;
    readonly drag: number;
    readonly flutter: number;
    readonly late: number;
    readonly pile: number;
    readonly push: Vector;
    readonly smooth: number;
    readonly tumble: number;
}

export class Shed {
    public readonly ink: Ink;
    private readonly asleep: Uint8Array;
    private readonly bends: Float32Array;
    private readonly cast: Cast;
    private readonly fall: Fall;
    private readonly group: string;
    private readonly levels: Float32Array;
    private readonly links: Float32Array;
    private readonly olds: Float32Array;
    private readonly phases: Float32Array;
    private readonly places: Float32Array;
    private readonly speeds: Float32Array;
    private readonly starts: Float32Array;
    private readonly strokes: readonly CastStroke[];
    private clock = -1;

    constructor(cast: Cast, group: string, ink: Ink, fall: Fall) {
        assert(cast !== null, 'the strokes come from a cast');
        assert(group.length > 0, 'the strokes share a group');
        assert(ink !== null, 'loose strokes are drawn with live ink');
        assert(fall.drag >= 0, 'the air never pushes a stroke along');

        const random = create_random(group.length * 7 + group.charCodeAt(group.length - 1));
        this.cast = cast;
        this.fall = fall;
        this.group = group;
        this.ink = ink;
        this.strokes = cast.read_strokes(group);

        const count = this.strokes.length;
        this.asleep = new Uint8Array(count);
        this.bends = new Float32Array(count * BENDS);
        this.levels = Float32Array.from({ length: count }, () => FLOOR + random() * fall.pile);
        this.links = new Float32Array(count * LINKS);
        this.olds = new Float32Array(count * NODES * 3);
        this.phases = Float32Array.from({ length: count }, () => random() * 40);
        this.places = new Float32Array(count * NODES * 3);
        this.speeds = new Float32Array(count * NODES * 3);
        this.starts = Float32Array.from({ length: count }, (_, stroke) => (
            at(at(this.strokes, stroke).lines, INK_FIELDS - 1) * fall.late
        ));

        for (let stroke = 0; stroke < count; stroke += 1) this.measure(stroke);
    }

    public get loose(): boolean {
        return this.clock >= 0;
    }

    public advance(spent: number): void {
        assert(spent >= 0, 'time ran backwards');

        if (this.clock < 0) return;

        if (this.clock > SETTLED) return;

        const frames = Math.min(FRAMES_MOST, Math.max(1, Math.round(spent / FRAME)));

        if (spent === 0) return;

        for (let frame = 0; frame < frames; frame += 1) {
            this.clock += spent / frames;
            this.step(spent / frames);
        }

        this.draw();
    }

    public read_fallen(): number {
        assert(this.strokes.length > 0, 'nothing can fall');

        if (this.clock < 0) return 0;

        let total = 0;

        for (const [stroke, { lines }] of this.strokes.entries()) {
            total += at(lines, 1) - at(this.places, stroke * NODES * 3 + 1);
        }

        const fallen = Math.max(0, total / this.strokes.length);
        assert(Number.isFinite(fallen), 'a stroke came apart');

        return fallen;
    }

    public release(): void {
        if (this.clock >= 0) return;

        this.asleep.fill(0);
        this.clock = 0;

        for (let stroke = 0; stroke < this.strokes.length; stroke += 1) this.attach(stroke);

        this.draw();
    }

    public restore(): void {
        this.clock = -1;
        this.ink.clear();
    }

    public show(light: number, grown: number, kept: number): void {
        assert(light >= 0, 'paint is never darker than black');
        assert(grown >= 0, 'a stroke is never shorter than nothing');
        assert(kept >= 0, 'a stroke is never fainter than nothing');

        this.cast.level(this.group, { cover: this.loose ? 0 : 1, grown, light });
        this.ink.level('shed', { cover: kept, light });
    }

    private attach(stroke: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');

        const { olds, places, speeds } = this;
        const { push, tumble } = this.fall;
        const phase = at(this.phases, stroke);

        for (let node = 0; node < NODES; node += 1) {
            const first = (stroke * NODES + node) * 3;
            const spun = ((node / LINKS - 0.5) * 9 + 1) * tumble;
            this.follow(stroke, node);

            for (let axis = 0; axis < 3; axis += 1) {
                const wild = Math.sin(phase * (3 + axis * 2));
                olds[first + axis] = places[first + axis] ?? 0;
                speeds[first + axis] = (push[axis] ?? 0) + wild * spun;
            }
        }
    }

    private draw(): void {
        const { asleep, ink, places, strokes } = this;

        for (const [stroke, { lines }] of strokes.entries()) {
            if (asleep[stroke] === 1) continue;

            const first = stroke * SHED_POINTS * INK_FIELDS;
            const node = stroke * NODES * 3;

            for (let point = 0; point < SHED_POINTS; point += 1) {
                const to = first + point * INK_FIELDS;

                for (let axis = 0; axis < 3; axis += 1) {
                    ink.lines[to + axis] = read_between(places, node + axis, point);
                }
            }

            this.finish(first, lines);
        }

        ink.fill(strokes.length);
    }

    private finish(first: number, lines: Float32Array): void {
        assert(first >= 0, 'the strokes are counted from zero');
        assert(lines.length === SHED_POINTS * INK_FIELDS, 'a stroke has as many points as nodes');

        const list = this.ink.lines;
        let along = 0;

        for (let point = 0; point < SHED_POINTS; point += 1) {
            const to = first + point * INK_FIELDS;
            const before = first + Math.max(0, point - 1) * INK_FIELDS;
            const after = first + Math.min(SHED_POINTS - 1, point + 1) * INK_FIELDS;
            const x = (list[after] ?? 0) - (list[before] ?? 0);
            const y = (list[after + 1] ?? 0) - (list[before + 1] ?? 0);
            const z = (list[after + 2] ?? 0) - (list[before + 2] ?? 0);
            const size = Math.max(0.0001, Math.hypot(x, y, z));
            along += Math.hypot(
                (list[to] ?? 0) - (list[before] ?? 0),
                (list[to + 1] ?? 0) - (list[before + 1] ?? 0),
                (list[to + 2] ?? 0) - (list[before + 2] ?? 0),
            );
            const from = point * INK_FIELDS;
            list[to + 3] = along;
            list[to + 4] = 0;
            list[to + 5] = 0.28;
            list[to + 6] = 0.96;
            list[to + 8] = x / size;
            list[to + 9] = y / size;
            list[to + 10] = z / size;
            list[to + 11] = at(lines, from + 11);
            list[to + 12] = 40;
            list[to + 13] = at(lines, from + 13) % TONES;
            list[to + 14] = at(lines, from + 14);
            list[to + 15] = 0;
        }

        for (let point = 0; point < SHED_POINTS; point += 1) {
            list[first + point * INK_FIELDS + 7] = along;
        }
    }

    private float(stroke: number, spent: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');
        assert(spent > 0, 'time ran backwards');

        const { olds, places, speeds } = this;
        const { coil, drag, flutter } = this.fall;
        const keeps = Math.exp(-drag * spent);
        const phase = at(this.phases, stroke);
        const level = at(this.levels, stroke) + 0.1;
        const winds = this.clock * (11 + phase % 5) * (phase % 2 < 1 ? 1 : -1) + phase;
        const wide = at(this.links, stroke * LINKS) * 0.25;

        for (let node = 0; node < NODES; node += 1) {
            const first = (stroke * NODES + node) * 3;
            const high = places[first + 1] ?? 0;
            const airy = high > level ? flutter : 0;
            const wound = high > level ? coil * Math.max(0, 1 - high / COIL_HIGH) : 0;
            const across = Math.sin(this.clock * 5.2 + phase + node * wide) * airy
                + Math.cos(winds) * wound;
            const deep = Math.cos(this.clock * 4.1 + phase * 1.7 + node * wide) * airy
                + Math.sin(winds) * wound;

            for (let axis = 0; axis < 3; axis += 1) {
                const pull = axis === 1 ? -GRAVITY : axis === 0 ? across : deep;
                const speed = ((speeds[first + axis] ?? 0) + pull * spent) * keeps;
                const place = places[first + axis] ?? 0;
                olds[first + axis] = place;
                places[first + axis] = place + speed * spent;
            }
        }
    }

    private follow(stroke: number, node: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');
        assert(node < NODES, 'the stroke has no such point');

        const { bones, lines, weights } = at(this.strokes, stroke);
        const { places } = this;
        const { poses } = this.cast;
        const first = (stroke * NODES + node) * 3;
        const point = node * 2;
        const from = point * INK_FIELDS;
        const [x, y, z] = [at(lines, from), at(lines, from + 1), at(lines, from + 2)];
        places.fill(0, first, first + 3);

        for (let slot = point * 4; slot < point * 4 + 4; slot += 1) {
            const weight = weights[slot] ?? 0;

            if (weight === 0) continue;

            for (let axis = 0; axis < 3; axis += 1) {
                const row = (bones[slot] ?? 0) * POSE_FIELDS + axis * 4;
                const turned = (poses[row] ?? 0) * x
                    + (poses[row + 1] ?? 0) * y
                    + (poses[row + 2] ?? 0) * z;
                const place = weight * (turned + (poses[row + 3] ?? 0));
                places[first + axis] = (places[first + axis] ?? 0) + place;
            }
        }
    }

    private land(stroke: number, spent: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');
        assert(spent > 0, 'time ran backwards');

        const { olds, places, speeds } = this;
        const level = at(this.levels, stroke);
        const slides = Math.exp(-GRIP * spent);
        let most = 0;

        for (let node = 0; node < NODES; node += 1) {
            const first = (stroke * NODES + node) * 3;
            const lands = (places[first + 1] ?? 0) <= level;

            if (lands) places[first + 1] = level;
            else most = STILL;

            for (let axis = 0; axis < 3; axis += 1) {
                const moved = (places[first + axis] ?? 0) - (olds[first + axis] ?? 0);
                most = Math.max(most, Math.abs(moved));
                speeds[first + axis] = moved / spent * (lands ? slides : 1);
            }
        }

        if (most < STILL) this.asleep[stroke] = 1;
    }

    private measure(stroke: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');

        const { lines } = at(this.strokes, stroke);
        assert(lines.length === SHED_POINTS * INK_FIELDS, 'a stroke has as many points as nodes');

        for (let link = 0; link < LINKS; link += 1) {
            this.links[stroke * LINKS + link] = read_gap(lines, link, link + 1);

            if (link < BENDS) this.bends[stroke * BENDS + link] = read_gap(lines, link, link + 2);
        }
    }

    private step(spent: number): void {
        assert(spent > 0, 'time ran backwards');

        for (let stroke = 0; stroke < this.strokes.length; stroke += 1) {
            if (this.asleep[stroke] === 1) continue;

            if (this.clock < at(this.starts, stroke)) {
                this.attach(stroke);

                continue;
            }

            this.float(stroke, spent);

            for (let round = 0; round < ROUNDS; round += 1) this.tighten(stroke);

            this.land(stroke, spent);
        }
    }

    private tighten(stroke: number): void {
        assert(stroke >= 0, 'the strokes are counted from zero');

        const { bends, links, places } = this;
        const { bend, smooth } = this.fall;
        const start = stroke * NODES * 3;

        for (let node = 1; node < NODES - 1; node += 1) {
            for (let axis = 0; axis < 3; axis += 1) {
                const here = start + node * 3 + axis;
                const middle = ((places[here - 3] ?? 0) + (places[here + 3] ?? 0)) / 2;
                places[here] = (places[here] ?? 0) * (1 - smooth) + middle * smooth;
            }
        }

        for (let link = 0; link < LINKS; link += 1) {
            const first = start + link * 3;

            if (link < BENDS) {
                draw(places, [first, first + 6], bends[stroke * BENDS + link] ?? 0, bend);
            }

            draw(places, [first, first + 3], links[stroke * LINKS + link] ?? 0, 1);
        }
    }
}

function draw(places: Float32Array, [a, b]: Pair, rest: number, strength: number): void {
    assert(places.length > b, 'the stroke has no such point');
    assert(b > a, 'a link joins two points');
    assert(rest >= 0, 'a stroke has a length');
    assert(strength >= 0, 'a stroke never pushes itself apart');

    const x = (places[b] ?? 0) - (places[a] ?? 0);
    const y = (places[b + 1] ?? 0) - (places[a + 1] ?? 0);
    const z = (places[b + 2] ?? 0) - (places[a + 2] ?? 0);
    const size = Math.max(0.0001, Math.sqrt(x * x + y * y + z * z));
    const share = (size - rest) / size / 2 * strength;
    places[a] = (places[a] ?? 0) + x * share;
    places[a + 1] = (places[a + 1] ?? 0) + y * share;
    places[a + 2] = (places[a + 2] ?? 0) + z * share;
    places[b] = (places[b] ?? 0) - x * share;
    places[b + 1] = (places[b + 1] ?? 0) - y * share;
    places[b + 2] = (places[b + 2] ?? 0) - z * share;
}

function read_between(places: Float32Array, first: number, point: number): number {
    assert(places.length > first, 'there is no such stroke');
    assert(first >= 0, 'the strokes are counted from zero');
    assert(point < SHED_POINTS, 'the stroke has no such point');

    const node = Math.floor(point / 2);
    const here = places[first + node * 3] ?? 0;

    if (point % 2 === 0) return here;

    const next = places[first + (node + 1) * 3] ?? 0;
    const before = places[first + Math.max(0, node - 1) * 3] ?? 0;
    const after = places[first + Math.min(NODES - 1, node + 2) * 3] ?? 0;
    const value = (9 * (here + next) - before - after) / 16;
    assert(Number.isFinite(value), 'a stroke came apart');

    return value;
}

function read_gap(lines: Float32Array, from: number, to: number): number {
    assert(lines.length > to * 2 * INK_FIELDS, 'the stroke has no such point');
    assert(from >= 0, 'the points are counted from zero');
    assert(to > from, 'a gap lies between two points');

    const a = from * 2 * INK_FIELDS;
    const b = to * 2 * INK_FIELDS;
    const gap = Math.hypot(
        at(lines, b) - at(lines, a),
        at(lines, b + 1) - at(lines, a + 1),
        at(lines, b + 2) - at(lines, a + 2),
    );
    assert(gap >= 0, 'a gap is never less than nothing');

    return gap;
}
