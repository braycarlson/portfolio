import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';
import { INK_FIELDS, type Ink } from '../../engine/ink';
import type { Cast, CastStroke } from '../../engine/cast';

const BENDS = 18;
const BLOCK = 16;
const COIL_HIGH = 4;
const DRAWN = 2;
const FLOOR = 0.06;
const FRAME = 1 / 60;
const FRAMES_MOST = 4;
const GRAVITY = 64;
const GRIP = 13;
const LINKS = 19;
const NODES = 20;
const POSE_FIELDS = 12;
const RESTED = 1;
const ROUNDS = 6;
const SETTLED = 6;
const STILL = 0.001;
const TONES = 8;

export const SHED_POINTS = NODES * 2 - 1;
export const SHED_POINTS_FAR = NODES;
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
    private readonly bends: Float64Array;
    private readonly cast: Cast;
    private readonly fall: Fall;
    private readonly group: string;
    private readonly levels: Float32Array;
    private readonly links: Float64Array;
    private readonly moving: Uint16Array;
    private readonly olds: Float64Array;
    private readonly phases: Float32Array;
    private readonly places: Float64Array;
    private readonly speeds: Float64Array;
    private readonly starts: Float32Array;
    private readonly strokes: readonly CastStroke[];
    private clock = -1;

    constructor(cast: Cast, group: string, ink: Ink, fall: Fall) {
        assert(cast !== null, 'the cast is null');
        assert(group.length > 0, 'the group name is empty');
        assert(ink !== null, 'the ink is null');
        assert(fall.drag >= 0, 'the drag is negative');

        const random = create_random(group.length * 7 + group.charCodeAt(group.length - 1));
        this.cast = cast;
        this.fall = fall;
        this.group = group;
        this.ink = ink;
        this.strokes = cast.read_strokes(group);

        const count = this.strokes.length;
        this.asleep = new Uint8Array(count);
        this.bends = new Float64Array(count * BENDS);
        this.levels = Float32Array.from({ length: count }, () => FLOOR + random() * fall.pile);
        this.links = new Float64Array(count * LINKS);
        this.moving = new Uint16Array(count);
        this.olds = new Float64Array(count * NODES * 3);
        this.phases = Float32Array.from({ length: count }, () => random() * 40);
        this.places = new Float64Array(count * NODES * 3);
        this.speeds = new Float64Array(count * NODES * 3);
        this.starts = Float32Array.from({ length: count }, (_, stroke) => (
            at(at(this.strokes, stroke).lines, INK_FIELDS - 1) * fall.late
        ));

        for (let stroke = 0; stroke < count; stroke += 1) this.measure(stroke);
    }

    public get loose(): boolean {
        return this.clock >= 0;
    }

    public advance(spent: number): void {
        assert(spent >= 0, 'the elapsed time is negative');

        if (this.clock < 0) return;

        if (this.clock > SETTLED) return;

        const frames = Math.min(FRAMES_MOST, Math.max(1, Math.round(spent / FRAME)));

        if (spent === 0) return;

        for (let stroke = 0; stroke < this.strokes.length; stroke += 1) {
            if (this.clock < at(this.starts, stroke)) this.follow(stroke);
        }

        for (let frame = 0; frame < frames; frame += 1) {
            this.clock += spent / frames;
            this.step(spent / frames);
        }

        this.draw();
    }

    public read_fallen(): number {
        assert(this.strokes.length > 0, 'the list of strokes is empty');

        if (this.clock < 0) return 0;

        let total = 0;

        for (const [stroke, { lines }] of this.strokes.entries()) {
            total += at(lines, 1) - at(this.places, stroke * NODES * 3 + 1);
        }

        const fallen = Math.max(0, total / this.strokes.length);
        assert(Number.isFinite(fallen), 'the fallen distance is not finite');

        return fallen;
    }

    public release(): void {
        if (this.clock >= 0) return;

        this.asleep.fill(0);
        this.clock = 0;

        for (let stroke = 0; stroke < this.strokes.length; stroke += 1) {
            this.follow(stroke);
            this.push(stroke);
        }

        this.draw();
    }

    public restore(): void {
        this.clock = -1;
        this.ink.clear();
    }

    public show(light: number, grown: number, kept: number): void {
        assert(light >= 0, 'the light level is negative');
        assert(grown >= 0, 'the growth is negative');
        assert(kept >= 0, 'the opacity is negative');

        this.cast.level(this.group, { cover: this.loose ? 0 : 1, grown, light });
        this.ink.level('shed', { cover: kept, light });
    }

    private draw(): void {
        const { asleep, ink, places, strokes } = this;
        assert(ink.size.strokes >= strokes.length, 'the ink has fewer strokes than the shed');

        let count = 0;

        for (let stroke = 0; stroke < strokes.length; stroke += 1) {
            if (asleep[stroke] === DRAWN) continue;
            if (asleep[stroke] === RESTED) asleep[stroke] = DRAWN;

            const first = stroke * SHED_POINTS * INK_FIELDS;
            curve(places, stroke * NODES * 3, ink.lines, first);
            trace(ink.lines, first);
            count += 1;
        }

        if (count > 0) ink.fill(strokes.length);
    }

    private flatten(first: number, last: number): void {
        assert(first < last, 'the range is empty');
        assert(last <= this.moving.length, 'the end of the range is out of bounds');

        const { moving, places } = this;
        const { smooth } = this.fall;

        for (let node = 1; node < NODES - 1; node += 1) {
            for (let index = first; index < last; index += 1) {
                const from = ((moving[index] ?? 0) * NODES + node) * 3;

                for (let here = from; here < from + 3; here += 1) {
                    const middle = ((places[here - 3] ?? 0) + (places[here + 3] ?? 0)) / 2;
                    places[here] = (places[here] ?? 0) * (1 - smooth) + middle * smooth;
                }
            }
        }
    }

    private float(first: number, last: number, spent: number): void {
        assert(first < last, 'the range is empty');
        assert(last <= this.moving.length, 'the end of the range is out of bounds');
        assert(spent > 0, 'the elapsed time is not positive');

        const { clock, levels, links, moving, olds, phases, places, speeds } = this;
        const { coil, drag, flutter } = this.fall;
        const keeps = Math.exp(-drag * spent);

        for (let index = first; index < last; index += 1) {
            const stroke = moving[index] ?? 0;
            const phase = phases[stroke] ?? 0;
            const level = (levels[stroke] ?? 0) + 0.1;
            const winds = clock * (11 + phase % 5) * (phase % 2 < 1 ? 1 : -1) + phase;
            const wound_x = coil * Math.cos(winds);
            const wound_z = coil * Math.sin(winds);
            const wave_x = clock * 5.2 + phase;
            const wave_z = clock * 4.1 + phase * 1.7;
            const sine_x = Math.sin(wave_x) * flutter;
            const sine_z = Math.sin(wave_z) * flutter;
            const cosine_x = Math.cos(wave_x) * flutter;
            const cosine_z = Math.cos(wave_z) * flutter;
            const wide = (links[stroke * LINKS] ?? 0) * 0.25;
            const sine = Math.sin(wide);
            const cosine = Math.cos(wide);
            let across = 0;
            let along = 1;

            for (let node = 0; node < NODES; node += 1) {
                const to = (stroke * NODES + node) * 3;
                const x = places[to] ?? 0;
                const y = places[to + 1] ?? 0;
                const z = places[to + 2] ?? 0;
                const airy = y > level ? 1 : 0;
                const wound = airy * Math.max(0, 1 - y / COIL_HIGH);
                const pull_x = (sine_x * along + cosine_x * across) * airy + wound_x * wound;
                const pull_z = (cosine_z * along - sine_z * across) * airy + wound_z * wound;
                olds[to] = x;
                olds[to + 1] = y;
                olds[to + 2] = z;
                places[to] = x + ((speeds[to] ?? 0) + pull_x * spent) * keeps * spent;
                places[to + 1] = y + ((speeds[to + 1] ?? 0) - GRAVITY * spent) * keeps * spent;
                places[to + 2] = z + ((speeds[to + 2] ?? 0) + pull_z * spent) * keeps * spent;

                const next = along * cosine - across * sine;
                across = across * cosine + along * sine;
                along = next;
            }
        }
    }

    private follow(stroke: number): void {
        assert(stroke >= 0, 'the stroke index is negative');

        const { bones, lines, weights } = at(this.strokes, stroke);
        const { places } = this;
        const { poses } = this.cast;

        for (let node = 0; node < NODES; node += 1) {
            const from = node * 2 * INK_FIELDS;
            const x = lines[from] ?? 0;
            const y = lines[from + 1] ?? 0;
            const z = lines[from + 2] ?? 0;
            const to = (stroke * NODES + node) * 3;

            for (let axis = 0; axis < 3; axis += 1) {
                let place = 0;

                for (let slot = node * 8; slot < node * 8 + 4; slot += 1) {
                    const row = (bones[slot] ?? 0) * POSE_FIELDS + axis * 4;

                    const turned = (poses[row] ?? 0) * x
                        + (poses[row + 1] ?? 0) * y
                        + (poses[row + 2] ?? 0) * z;

                    place += (weights[slot] ?? 0) * (turned + (poses[row + 3] ?? 0));
                }

                places[to + axis] = place;
            }
        }
    }

    private land(first: number, last: number, spent: number): void {
        assert(first < last, 'the range is empty');
        assert(last <= this.moving.length, 'the end of the range is out of bounds');
        assert(spent > 0, 'the elapsed time is not positive');

        const { asleep, levels, moving, olds, places, speeds } = this;
        const slides = Math.exp(-GRIP * spent);

        for (let index = first; index < last; index += 1) {
            const stroke = moving[index] ?? 0;
            const level = levels[stroke] ?? 0;
            let most = 0;

            for (let node = 0; node < NODES; node += 1) {
                const to = (stroke * NODES + node) * 3;
                const lands = (places[to + 1] ?? 0) <= level;
                const share = (lands ? slides : 1) / spent;

                if (lands) places[to + 1] = level;
                else most = STILL;

                for (let here = to; here < to + 3; here += 1) {
                    const moved = (places[here] ?? 0) - (olds[here] ?? 0);
                    most = Math.max(most, Math.abs(moved));
                    speeds[here] = moved * share;
                }
            }

            if (most < STILL) asleep[stroke] = RESTED;
        }
    }

    private measure(stroke: number): void {
        assert(stroke >= 0, 'the stroke index is negative');

        const { lines } = at(this.strokes, stroke);
        assert(lines.length === SHED_POINTS * INK_FIELDS, 'the number of values is incorrect');

        for (let link = 0; link < LINKS; link += 1) {
            this.links[stroke * LINKS + link] = read_gap(lines, link, link + 1);

            if (link < BENDS) this.bends[stroke * BENDS + link] = read_gap(lines, link, link + 2);
        }

        this.prime(stroke, lines);
    }

    private prime(stroke: number, lines: Float32Array): void {
        assert(stroke >= 0, 'the stroke index is negative');
        assert(lines.length === SHED_POINTS * INK_FIELDS, 'the number of values is incorrect');

        const list = this.ink.lines;
        const first = stroke * SHED_POINTS * INK_FIELDS;

        for (let from = 0; from < lines.length; from += INK_FIELDS) {
            const to = first + from;
            list[to + 4] = 0;
            list[to + 5] = 0.28;
            list[to + 6] = 0.96;
            list[to + 11] = at(lines, from + 11);
            list[to + 12] = 40;
            list[to + 13] = at(lines, from + 13) % TONES;
            list[to + 14] = at(lines, from + 14);
            list[to + 15] = 0;
        }
    }

    private pull(first: number, last: number, link: number, gap: number): void {
        assert(first < last, 'the range is empty');
        assert(last <= this.moving.length, 'the end of the range is out of bounds');
        assert(link + gap < NODES, 'the node index is out of range');
        assert(gap > 0, 'the node distance is not positive');

        const { moving, places } = this;
        const rests = gap === 1 ? this.links : this.bends;
        const strength = (gap === 1 ? 1 : this.fall.bend) / 2;
        const width = NODES - gap;

        for (let index = first; index < last; index += 1) {
            const stroke = moving[index] ?? 0;
            const a = (stroke * NODES + link) * 3;
            const b = a + gap * 3;
            const a_x = places[a] ?? 0;
            const a_y = places[a + 1] ?? 0;
            const a_z = places[a + 2] ?? 0;
            const b_x = places[b] ?? 0;
            const b_y = places[b + 1] ?? 0;
            const b_z = places[b + 2] ?? 0;
            const x = b_x - a_x;
            const y = b_y - a_y;
            const z = b_z - a_z;
            const size = Math.max(0.0001, Math.sqrt(x * x + y * y + z * z));
            const share = (size - (rests[stroke * width + link] ?? 0)) / size * strength;
            places[a] = a_x + x * share;
            places[a + 1] = a_y + y * share;
            places[a + 2] = a_z + z * share;
            places[b] = b_x - x * share;
            places[b + 1] = b_y - y * share;
            places[b + 2] = b_z - z * share;
        }
    }

    private push(stroke: number): void {
        assert(stroke >= 0, 'the stroke index is negative');

        const { push, tumble } = this.fall;
        const phase = at(this.phases, stroke);

        for (let node = 0; node < NODES; node += 1) {
            const first = (stroke * NODES + node) * 3;
            const spun = ((node / LINKS - 0.5) * 9 + 1) * tumble;

            for (let axis = 0; axis < 3; axis += 1) {
                const wild = Math.sin(phase * (3 + axis * 2));
                this.speeds[first + axis] = (push[axis] ?? 0) + wild * spun;
            }
        }
    }

    private rouse(): number {
        const { asleep, clock, moving, starts, strokes } = this;
        assert(clock >= 0, 'the fall time is negative');

        let count = 0;

        for (let stroke = 0; stroke < strokes.length; stroke += 1) {
            if ((asleep[stroke] ?? 0) > 0) continue;
            if (clock < (starts[stroke] ?? 0)) continue;

            moving[count] = stroke;
            count += 1;
        }

        assert(count <= strokes.length, 'the number of moving strokes is too large');

        return count;
    }

    private step(spent: number): void {
        assert(spent > 0, 'the elapsed time is not positive');

        const count = this.rouse();

        for (let first = 0; first < count; first += BLOCK) {
            const last = Math.min(count, first + BLOCK);
            this.float(first, last, spent);

            for (let round = 0; round < ROUNDS; round += 1) this.tighten(first, last);

            this.land(first, last, spent);
        }
    }

    private tighten(first: number, last: number): void {
        assert(first < last, 'the range is empty');
        assert(last <= this.moving.length, 'the end of the range is out of bounds');

        const { bend, smooth } = this.fall;
        const bends = bend > 0 ? BENDS : 0;

        if (smooth > 0) this.flatten(first, last);

        for (let link = 0; link < LINKS; link += 1) {
            if (link < bends) this.pull(first, last, link, 2);

            this.pull(first, last, link, 1);
        }
    }
}

function curve(places: Float64Array, start: number, lines: Float32Array, first: number): void {
    assert(places.length >= start + NODES * 3, 'the stroke index is out of range');
    assert(lines.length >= first + SHED_POINTS * INK_FIELDS, 'the line array is too short');

    for (let node = 0; node < NODES; node += 1) {
        const to = first + node * 2 * INK_FIELDS;

        for (let axis = 0; axis < 3; axis += 1) {
            const from = start + node * 3 + axis;
            const here = places[from] ?? 0;
            lines[to + axis] = here;

            if (node === LINKS) continue;

            const next = places[from + 3] ?? 0;
            const before = node === 0 ? here : places[from - 3] ?? 0;
            const after = node === LINKS - 1 ? next : places[from + 6] ?? 0;
            lines[to + INK_FIELDS + axis] = (9 * (here + next) - before - after) / 16;
        }
    }

    assert(Number.isFinite(lines[first] ?? 0), 'the start of the line is not finite');
}

function read_gap(lines: Float32Array, from: number, to: number): number {
    assert(lines.length > to * 2 * INK_FIELDS, 'the point index is out of range');
    assert(from >= 0, 'the point index is negative');
    assert(to > from, 'the second point is not after the first point');

    const a = from * 2 * INK_FIELDS;
    const b = to * 2 * INK_FIELDS;
    const gap = Math.hypot(
        at(lines, b) - at(lines, a),
        at(lines, b + 1) - at(lines, a + 1),
        at(lines, b + 2) - at(lines, a + 2),
    );
    assert(gap >= 0, 'the gap is negative');

    return gap;
}

function trace(lines: Float32Array, first: number): void {
    assert(first >= 0, 'the start index is negative');
    assert(lines.length >= first + SHED_POINTS * INK_FIELDS, 'the line array is too short');

    const last = first + (SHED_POINTS - 1) * INK_FIELDS;
    let along = 0;
    let here_x = lines[first] ?? 0;
    let here_y = lines[first + 1] ?? 0;
    let here_z = lines[first + 2] ?? 0;
    let before_x = here_x;
    let before_y = here_y;
    let before_z = here_z;

    for (let to = first; to <= last; to += INK_FIELDS) {
        const after = Math.min(last, to + INK_FIELDS);
        const after_x = lines[after] ?? 0;
        const after_y = lines[after + 1] ?? 0;
        const after_z = lines[after + 2] ?? 0;
        const x = here_x - before_x;
        const y = here_y - before_y;
        const z = here_z - before_z;
        along += Math.sqrt(x * x + y * y + z * z);
        lines[to + 3] = along;
        lines[to + 8] = after_x - before_x;
        lines[to + 9] = after_y - before_y;
        lines[to + 10] = after_z - before_z;
        before_x = here_x;
        before_y = here_y;
        before_z = here_z;
        here_x = after_x;
        here_y = after_y;
        here_z = after_z;
    }

    for (let to = first; to <= last; to += INK_FIELDS) lines[to + 7] = along;
}
