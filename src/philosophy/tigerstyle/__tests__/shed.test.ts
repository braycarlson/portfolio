import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import {
    add,
    at,
    distance,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { spin } from '../engine/basis';
import { Ink, INK_FIELDS } from '../engine/ink';
import { follow } from '../engine/path';
import { Shed, SHED_GROUPS, SHED_POINTS, type Fall } from '../scenes/simplicity-and-elegance/shed';
import { create_gpu, create_library } from './fakes';
import type { Cast, CastStroke } from '../engine/cast';
import address from '../scenes/simplicity-and-elegance/cast.bin?url';
import layout from '../scenes/simplicity-and-elegance/cast.json';

const CURTAIN = 'drop5';

const FALL: Fall = Object.freeze({
    bend: 0,
    coil: 190,
    drag: 0.9,
    flutter: 3,
    late: 0.22,
    pile: 0.5,
    push: [0, 0, 0],
    smooth: 0.012,
    tumble: 0.1,
} as const);

const FRAME = 1 / 60;
const FRINGE = 'drop1';

const FLUTTERS: Fall = Object.freeze({
    bend: 0.5,
    coil: 0,
    drag: 3.6,
    flutter: 40,
    late: 0.7,
    pile: 0.8,
    push: [2, 7, 2],
    smooth: 0,
    tumble: 3.4,
} as const);

const NODES = (SHED_POINTS + 1) / 2;
const POSE_FIELDS = 12;
const ROUNDS = 6;
const STILL = 0.001;

interface Bench {
    readonly cast: Cast;
    readonly shed: Shed;
    readonly strokes: readonly CastStroke[];
}

interface Strand {
    readonly level: number;
    readonly nodes: Vector[];
    readonly phase: number;
    readonly rests: readonly Vector[];
    readonly speeds: Vector[];
    readonly start: number;
    rested: boolean;
}

async function create_bench(group = CURTAIN, fall = FALL): Promise<Bench> {
    assert(group.startsWith('drop'), 'only the layers that fall are shed');
    assert(fall.drag > 0, 'the air slows a stroke down');

    const cast = await create_library().load(layout, address);
    pose(cast, 20);

    const strokes = cast.read_strokes(group);
    const size = { points: SHED_POINTS, strokes: strokes.length };
    const shed = new Shed(cast, group, new Ink(create_gpu(), size, SHED_GROUPS), fall);

    return { cast, shed, strokes };
}

function create_strands(bench: Bench, group: string, fall: Fall): readonly Strand[] {
    assert(bench.strokes.length > 0, 'nothing falls');
    assert(group.length > 0, 'the strokes share a group');
    assert(fall.pile >= 0, 'the strokes pile up from the floor');

    const random = create_random(group.length * 7 + group.charCodeAt(group.length - 1));
    const levels = bench.strokes.map(() => Math.fround(0.06 + random() * fall.pile));
    const phases = bench.strokes.map(() => Math.fround(random() * 40));

    return bench.strokes.map(({ lines }, stroke): Strand => {
        const phase = at(phases, stroke);

        const rests = Array.from({ length: NODES }, (_, node): Vector => {
            const [x, y, z] = lines.subarray(node * 2 * INK_FIELDS, node * 2 * INK_FIELDS + 3);

            return [x ?? 0, y ?? 0, z ?? 0];
        });

        const speeds = rests.map((_, node): Vector => {
            const spun = ((node / (NODES - 1) - 0.5) * 9 + 1) * fall.tumble;
            const wild: Vector = [Math.sin(phase * 3), Math.sin(phase * 5), Math.sin(phase * 7)];

            return add(fall.push, scale(wild, spun));
        });

        return {
            level: at(levels, stroke),
            nodes: rests.map((_, node) => read_painted(bench, stroke, node * 2)),
            phase,
            rested: false,
            rests,
            speeds,
            start: Math.fround(at(lines, INK_FIELDS - 1) * fall.late),
        };
    });
}

function join({ nodes, rests }: Strand, from: number, to: number, strength: number): void {
    assert(nodes.length === rests.length, 'a strand keeps its points');
    assert(from < to, 'a link leads down the strand');
    assert(strength >= 0, 'a link never pushes its ends apart');

    const [start, end] = [at(nodes, from), at(nodes, to)];
    const long = distance(at(rests, from), at(rests, to));
    const share = (1 - long / distance(start, end)) / 2 * strength;
    const moved = scale(subtract(end, start), share);
    nodes[from] = add(start, moved);
    nodes[to] = subtract(end, moved);
}

function land({ level, nodes, speeds }: Strand, olds: readonly Vector[]): boolean {
    assert(olds.length === nodes.length, 'a strand keeps its points');
    assert(speeds.length === nodes.length, 'a strand keeps its points');
    assert(level > 0, 'the floor is below the pile');

    let rested = true;

    for (const [node, [x, y, z]] of nodes.entries()) {
        const lands = y <= level;
        const place: Vector = [x, lands ? level : y, z];
        const moved = subtract(place, at(olds, node));
        nodes[node] = place;
        speeds[node] = scale(moved, (lands ? Math.exp(-13 * FRAME) : 1) / FRAME);
        rested = rested && lands && Math.max(...moved.map(Math.abs)) < STILL;
    }

    return rested;
}

function let_fall(strand: Strand, fall: Fall, clock: number): void {
    assert(strand.nodes.length === NODES, 'a strand keeps its points');
    assert(fall.drag > 0, 'the air slows a stroke down');
    assert(clock > 0, 'nothing has fallen yet');

    if (strand.rested) return;
    if (clock < strand.start) return;

    const { level, nodes, phase, rests, speeds } = strand;
    const olds = [...nodes];
    const wide = distance(at(rests, 0), at(rests, 1)) * 0.25;
    const winds = clock * (11 + phase % 5) * (phase % 2 < 1 ? 1 : -1) + phase;

    for (const [node, place] of olds.entries()) {
        const airy = place[1] > level + 0.1 ? 1 : 0;
        const wound = airy * fall.coil * Math.max(0, 1 - place[1] / 4);

        const pull: Vector = [
            Math.sin(clock * 5.2 + phase + node * wide) * airy * fall.flutter
                + Math.cos(winds) * wound,
            -64,
            Math.cos(clock * 4.1 + phase * 1.7 + node * wide) * airy * fall.flutter
                + Math.sin(winds) * wound,
        ];

        const speed = scale(
            add(at(speeds, node), scale(pull, FRAME)),
            Math.exp(-fall.drag * FRAME),
        );

        nodes[node] = add(place, scale(speed, FRAME));
    }

    for (let round = 0; round < ROUNDS; round += 1) {
        for (let node = 1; node < NODES - 1; node += 1) {
            const middle = scale(add(at(nodes, node - 1), at(nodes, node + 1)), fall.smooth / 2);
            nodes[node] = add(scale(at(nodes, node), 1 - fall.smooth), middle);
        }

        for (let node = 0; node < NODES - 1; node += 1) {
            if (node < NODES - 2) join(strand, node, node + 2, fall.bend);

            join(strand, node, node + 1, 1);
        }
    }

    strand.rested = land(strand, olds);
}

function list_nodes(points: readonly Vector[]): readonly Vector[] {
    assert(points.length === SHED_POINTS, 'a stroke is not drawn whole');

    return points.filter((_, point) => point % 2 === 0);
}

function measure(nodes: readonly Vector[]): number {
    assert(nodes.length > 1, 'a stroke leads from one place to another');

    return nodes.slice(1).reduce((sum, node, index) => sum + distance(at(nodes, index), node), 0);
}

function pose(cast: Cast, degrees: number): void {
    assert(cast.layout.bones.length > 0, 'nobody is posed');
    assert(Number.isFinite(degrees), 'the singer faces somewhere');

    cast.put([2, 0, 1], degrees);

    for (const bone of cast.layout.bones) cast.move(bone, spin([0, 1, 0.2], 12), [0, 1, 0]);
}

function read_drawn({ shed }: Bench, stroke: number): readonly Vector[] {
    assert(shed.loose, 'the strokes still hang where they were painted');
    assert(stroke >= 0, 'the strokes are counted from zero');

    const { painted } = shed.ink;

    return Array.from({ length: SHED_POINTS }, (_, point): Vector => {
        const first = (stroke * SHED_POINTS + point) * INK_FIELDS;

        return [at(painted, first), at(painted, first + 1), at(painted, first + 2)];
    });
}

function read_painted({ cast, strokes }: Bench, stroke: number, point: number): Vector {
    assert(cast.poses.length > 0, 'nobody is posed');
    assert(point < SHED_POINTS, 'the stroke has no such point');
    assert(stroke < strokes.length, 'there is no such stroke');

    const { bones, lines, weights } = at(strokes, stroke);
    const spot = Array.from(lines.subarray(point * INK_FIELDS, point * INK_FIELDS + 3));
    let place: Vector = [0, 0, 0];

    for (let slot = point * 4; slot < point * 4 + 4; slot += 1) {
        const first = at(bones, slot) * POSE_FIELDS;

        const moved = [0, 4, 8].map((row) => (
            [...spot, 1].reduce((sum, size, column) => (
                sum + size * at(cast.poses, first + row + column)
            ), 0)
        )) as unknown as Vector;

        place = add(place, scale(moved, at(weights, slot)));
    }

    return place;
}

afterAll(() => { mock.restore(); });

describe('the curtain that falls', () => {
    test.each([
        ['curtain', CURTAIN, FALL],
        ['fringe', FRINGE, FLUTTERS],
    ])('moves each strand of the %s by the plain laws of its fall', async (_, group, fall) => {
        const bench = await create_bench(group, fall);
        const strands = create_strands(bench, group, fall);
        bench.shed.release();
        let clock = 0;

        for (let frame = 1; frame <= 100; frame += 1) {
            bench.shed.advance(FRAME);
            clock += FRAME;

            for (let stroke = 0; stroke < strands.length; stroke += 9) {
                const strand = at(strands, stroke);
                let_fall(strand, fall, clock);

                if (frame % 20 > 0) continue;

                const gaps = list_nodes(read_drawn(bench, stroke)).map((node, index) => (
                    distance(node, at(strand.nodes, index))
                ));

                expect(Math.max(...gaps)).toBeLessThan(1e-3);
            }
        }
    });

    test('hangs on the singer until each strand lets go', async () => {
        const bench = await create_bench();
        const { cast, shed, strokes } = bench;
        const late = strokes.map(({ lines }) => at(lines, INK_FIELDS - 1) * FALL.late);
        shed.release();
        pose(cast, 80);
        shed.advance(FRAME);

        const gaps = strokes.map((_, stroke) => Math.max(
            ...list_nodes(read_drawn(bench, stroke)).map((node, index) => (
                distance(node, read_painted(bench, stroke, index * 2))
            )),
        ));

        const hung = gaps.filter((_, stroke) => at(late, stroke) > FRAME);

        expect(hung.length).toBeGreaterThan(strokes.length / 2);
        expect(Math.max(...hung)).toBeLessThan(1e-4);
    });

    test('is not drawn again once every strand rests', async () => {
        const { shed } = await create_bench(FRINGE, { ...FLUTTERS, bend: 0, flutter: 0 });
        const fill = spyOn(shed.ink, 'fill');
        shed.release();

        for (let frame = 0; frame < 240; frame += 1) shed.advance(FRAME);

        const { painted } = shed.ink;
        const rested = [...painted];
        fill.mockClear();

        for (let frame = 0; frame < 60; frame += 1) shed.advance(FRAME);

        expect(fill).not.toHaveBeenCalled();
        expect([...painted]).toEqual(rested);
    });

    test('falls in the same way at 30 frames a second as at 60', async () => {
        const [slow, quick] = [await create_bench(), await create_bench()];
        slow.shed.release();
        quick.shed.release();

        for (let frame = 0; frame < 60; frame += 1) {
            slow.shed.advance(FRAME * 2);
            quick.shed.advance(FRAME);
            quick.shed.advance(FRAME);
        }

        expect(slow.shed.ink.painted).toEqual(quick.shed.ink.painted);
    });

    test('tells the shader how each point lies along its stroke', async () => {
        const bench = await create_bench();
        const { shed, strokes } = bench;
        shed.release();

        for (let frame = 0; frame < 40; frame += 1) shed.advance(FRAME);

        for (let stroke = 0; stroke < strokes.length; stroke += 7) {
            const drawn = read_drawn(bench, stroke);
            const { lines } = at(strokes, stroke);
            let along = 0;

            for (const [point, place] of drawn.entries()) {
                const first = (stroke * SHED_POINTS + point) * INK_FIELDS;
                const fields = shed.ink.painted.subarray(first, first + INK_FIELDS);
                const painted = lines.subarray(point * INK_FIELDS, (point + 1) * INK_FIELDS);
                const before = at(drawn, Math.max(0, point - 1));
                const after = at(drawn, Math.min(SHED_POINTS - 1, point + 1));
                const way = normalize([at(fields, 8), at(fields, 9), at(fields, 10)]);
                along += distance(before, place);

                expect(at(fields, 3)).toBeCloseTo(along, 3);
                expect(at(fields, 7)).toBeCloseTo(measure(drawn), 3);
                expect(distance(way, normalize(subtract(after, before)))).toBeLessThan(1e-3);
                expect([...fields.subarray(4, 7)]).toEqual([0, 0.28, 0.96].map(Math.fround));
                expect(at(fields, 11)).toBe(at(painted, 11));
                expect(at(fields, 13)).toBe(at(painted, 13) % 8);
                expect(at(fields, 14)).toBe(at(painted, 14));
            }
        }
    });

    test('leaves from where it was painted', async () => {
        const bench = await create_bench();
        bench.shed.release();

        for (let stroke = 0; stroke < bench.strokes.length; stroke += 1) {
            const drawn = read_drawn(bench, stroke);

            const gaps = list_nodes(drawn).map((node, index) => (
                distance(node, read_painted(bench, stroke, index * 2))
            ));

            expect(Math.max(...gaps)).toBeLessThan(1e-4);
        }
    });

    test('is drawn in smooth strands that keep their length all the way down', async () => {
        const bench = await create_bench();
        const { shed, strokes } = bench;
        shed.release();

        const longs = strokes.map((_, stroke) => measure(list_nodes(read_drawn(bench, stroke))));

        for (let frame = 0; frame < 150; frame += 1) {
            shed.advance(FRAME);

            if (frame % 30 > 0) continue;

            for (let stroke = 0; stroke < strokes.length; stroke += 7) {
                const drawn = read_drawn(bench, stroke);
                const nodes = list_nodes(drawn);

                const gaps = drawn.map((place, point) => (
                    distance(place, follow(nodes, point / (SHED_POINTS - 1)))
                ));

                expect(Math.max(...gaps)).toBeLessThan(1e-4);
                expect(measure(nodes) / at(longs, stroke)).toBeWithin(0.85, 1.05);
            }
        }
    });

    test('comes to rest on the floor and stays there', async () => {
        const bench = await create_bench();
        const { shed, strokes } = bench;
        shed.release();

        for (let frame = 0; frame < 400; frame += 1) shed.advance(FRAME);

        const rested = strokes.map((_, stroke) => read_drawn(bench, stroke));
        const highs = rested.map((places) => places.map(([, high]) => high)).flat();
        shed.advance(FRAME);
        const later = strokes.map((_, stroke) => read_drawn(bench, stroke));

        expect(Math.min(...highs)).toBeGreaterThan(0);
        expect(Math.max(...highs)).toBeLessThan(1.5);
        expect(later).toEqual(rested);
        expect(shed.read_fallen()).toBeGreaterThan(3);

        shed.restore();

        expect(shed.loose).toBe(false);
        expect(shed.ink.painted).toHaveLength(0);
    });
});
