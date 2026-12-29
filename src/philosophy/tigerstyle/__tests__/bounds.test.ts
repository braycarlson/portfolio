import { afterAll, describe, expect, mock, test } from 'bun:test';
import { join } from 'node:path';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import {
    add,
    at,
    cross,
    distance,
    dot,
    scale,
    type Vector,
} from '@/philosophy/engine/vector';
import { spin, type Basis } from '../engine/basis';
import { create_balls, find_depth, read_planes, type Plane } from '../engine/bounds';
import { INK_FIELDS } from '../engine/ink';
import { Pack } from '../engine/pack';
import { FIELD_WIDTH } from '../engine/paint';
import { unpack } from '../engine/unpack';
import { create_view, type View } from '../engine/view';
import { create_spots } from './chance';
import { create_library } from './fakes';
import { load_skin, read_point, type Skin } from './skin';
import type { Cast, CastLayout } from '../engine/cast';

const BALL_FIELDS = 5;
const EDGES = Object.freeze([-0.5, 0, 0.5]);
const FLIPS = Object.freeze([1, -1]);
const GLANCES = 6;
const HOME = join(import.meta.dir, '..');
const MODELS = Object.freeze([...new Bun.Glob('**/*.bin').scanSync(HOME)].sort());
const POINTS = 400;
const SLACK = 2 * (Math.hypot(4, 4, 4) + 1);
const VIEWS = 60;

const EYES = create_spots(321, VIEWS, 40);
const GOALS = create_spots(322, VIEWS, 25);
const TURNS = create_spots(323, 300, 1);

function create_shot(index: number): View {
    assert(index < VIEWS, 'the view index is out of range');

    const [x, y, z] = at(EYES, index);
    const shot = { angle: 18 + index, eye: [x, Math.abs(y), z] as const, goal: at(GOALS, index) };

    return create_view({ ...shot, shift: [(index % 3 - 1) / 4, (index % 5 - 2) / 9] }, 16 / 9);
}

function find_nearest(planes: readonly Plane[], places: readonly Vector[]): number {
    assert(places.length > 0, 'the list of positions is empty');
    assert(planes.length > 1, 'the view has fewer than 2 planes');

    let nearest = Infinity;

    for (const place of places) {
        const levels = planes.map(([x, y, z, shift]) => dot([x, y, z], place) + shift);

        if (Math.min(...levels) > -SLACK) nearest = Math.min(nearest, at(levels, 0));
    }

    return nearest;
}

function list_depths(view: View, places: readonly Vector[], flip: number): readonly number[] {
    assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');
    assert(places.length > 0, 'the list of positions is empty');
    assert(view.matrix.length === 16, 'the view matrix does not have 16 elements');

    return places.flatMap(([x, y, z]) => {
        const [across, above, , ahead] = [0, 1, 2, 3].map((row) => (
            at(view.matrix, row) * x
            + at(view.matrix, row + 4) * y * flip
            + at(view.matrix, row + 8) * z
            + at(view.matrix, row + 12)
        )) as [number, number, number, number];

        const beside = Math.max(Math.abs(across), Math.abs(above));

        return ahead > beside ? [ahead] : [];
    });
}

function list_outside(skin: Skin, balls: Float32Array, count: number): readonly Vector[] {
    assert(balls.length % BALL_FIELDS === 0, 'the length of the ball data is incorrect');
    assert(count > 0, 'the number of bones is not positive');
    assert(skin.weights.length === skin.count * 4, 'the skin does not have 4 weights per point');

    const spheres = Array.from({ length: count }, (): (readonly [Vector, number])[] => []);

    for (let first = 0; first < balls.length; first += BALL_FIELDS) {
        const [x, y, z, size, bone] = balls.subarray(first, first + BALL_FIELDS);
        at(spheres, bone ?? 0).push([[x ?? 0, y ?? 0, z ?? 0], size ?? 0]);
    }

    return Array.from({ length: skin.count * 4 }, (_, hold) => hold).flatMap((hold) => {
        if (at(skin.weights, hold) === 0) return [];

        const place = [0, 1, 2].map((axis) => (
            at(skin.places, Math.floor(hold / 4) * 3 + axis)
        )) as unknown as Vector;

        const held = at(spheres, at(skin.bones, hold)).some(([middle, size]) => (
            distance(middle, place) <= size
        ));

        return held ? [] : [place];
    });
}

function list_places(cast: Cast, skin: Skin, points: number): readonly Vector[] {
    assert(cast.poses.length > 0, 'the list of poses is empty');
    assert(points > 0, 'the number of points is not positive');
    assert(skin.weights.length === skin.count * 4, 'the skin does not have 4 weights per point');

    const stride = Math.max(1, Math.floor(skin.count / points));
    const count = Math.floor(skin.count / stride);

    return Array.from({ length: count }, (_, index) => read_point(cast, skin, index * stride));
}

async function load_paint(layout: CastLayout, address: string): Promise<Skin> {
    assert(address.length > 0, 'the address of the paint file is empty');
    assert(layout.groups.length > 0, 'the layout has no paint groups');

    const pack = await Pack.load(address, layout.arrays);
    const lines = pack.read('line');
    const count = lines.length / INK_FIELDS * EDGES.length;

    const places = Float32Array.from({ length: count * 3 }, (_, slot) => (
        at(read_edge(lines, Math.floor(slot / 3)), slot % 3)
    ));

    const [bones, weights] = [pack.read('line_bone'), pack.read('line_weight')].map((holds) => (
        Array.from({ length: count * 4 }, (_, hold) => (
            at(holds, Math.floor(hold / 4 / EDGES.length) * 4 + hold % 4)
        ))
    )) as [number[], number[]];

    return { bones, corners: [], count, leads: [], places, weights };
}

async function open(name: string): Promise<readonly [Cast, readonly Skin[]]> {
    assert(name.endsWith('.bin'), 'the file name does not end with .bin');

    const address = join(HOME, name);
    const layout: CastLayout = await Bun.file(address.replace('.bin', '.json')).json();
    const cast = await create_library().load(layout, address);
    const skins = await Promise.all([load_paint(layout, address), load_skin(layout, address)]);

    return [cast, skins];
}

function read_edge(lines: ArrayLike<number>, point: number): Vector {
    assert(lines.length % INK_FIELDS === 0, 'the length of the line data is incorrect');
    assert(point >= 0, 'the point index is negative');

    const first = Math.floor(point / EDGES.length) * INK_FIELDS;

    const [place, facing, way] = [0, 3, 6].map((field): Vector => [
        at(lines, first + field),
        at(lines, first + field + 1),
        at(lines, first + field + 2),
    ]) as [Vector, Vector, Vector];

    const reach = at(lines, first + FIELD_WIDTH) * at(EDGES, point % EDGES.length);

    return add(place, scale(cross(facing, way), reach));
}

function run<Result>(work: () => Result): Promise<Result> {
    assert(typeof work === 'function', 'the work callback is not a function');

    return Promise.resolve(work());
}

function stretch(turned: Basis, size: number): Basis {
    assert(size > 0, 'the scale of the bone is not positive');
    assert(turned.length === 3, 'the basis does not have 3 axes');

    return [scale(turned[0], size), scale(turned[1], size), scale(turned[2], size)];
}

afterAll(() => { mock.restore(); });

describe.each([...MODELS])('the posed model %s', (name) => {
    test('find_depth returns at most the depth of the nearest visible point', async () => {
        const [cast, skins] = await open(name);
        const random = create_random(name.length);
        let seen = 0;

        for (let index = 0; index < VIEWS; index += 1) {
            cast.put(scale(at(GOALS, index), 0.4), random() * 360);

            for (const [slot, bone] of cast.layout.bones.entries()) {
                const turned = spin(at(TURNS, (slot + index) % TURNS.length), mix(-9, 9, random()));
                const size = index % 2 > 0 ? mix(0.8, 1.6, random()) : 1;
                cast.move(bone, stretch(turned, size), scale(at(TURNS, slot % TURNS.length), 0.5));
            }

            cast.settle(1);
            const places = skins.flatMap((skin) => list_places(cast, skin, POINTS));

            for (const flip of FLIPS) {
                const view = create_shot(index);
                const depth = cast.find_depth(read_planes(view, flip));
                const depths = list_depths(view, places, flip);

                if (depths.length === 0) continue;

                seen += 1;

                expect(depth).not.toBeNull();
                expect(depth).toBeLessThanOrEqual(Math.min(...depths) + 1e-3);
            }
        }

        expect(seen).toBeGreaterThan(VIEWS / 4);
    });
});

describe.each([...MODELS])('the model %s at rest', (name) => {
    test('find_depth returns at least the depth of the nearest point minus the slack', async () => {
        const [cast, skins] = await open(name);
        cast.settle(1);
        const places = skins.flatMap((skin) => list_places(cast, skin, Infinity));
        let seen = 0;

        for (let index = 0; index < VIEWS; index += 1) {
            if (seen === GLANCES) break;

            const flip = at(FLIPS, index % 2);
            const view = create_shot(index);

            if (list_depths(view, places, flip).length === 0) continue;

            const planes = read_planes(view, flip);
            seen += 1;

            expect(cast.find_depth(planes)).toBeGreaterThan(find_nearest(planes, places) - SLACK);
        }

        expect(seen).toBe(GLANCES);
    });

    test('the balls of the bones contain the skin and the full width of the paint', async () => {
        const [cast, skins] = await open(name);
        const { arrays, bones } = cast.layout;
        const parcel = { address: join(HOME, name), arrays, bones: bones.length, loops: false };
        const { balls } = await unpack(parcel, run);
        const outside = skins.flatMap((skin) => list_outside(skin, balls, bones.length));

        expect(outside).toEqual([]);
    });
});

describe('a floor that is wider than the picture', () => {
    const places = Float32Array.of(-200, 0, -200, 200, 0, -200, 200, 0, 200, -200, 0, 200);
    const weights = Float32Array.from({ length: 16 }, (_, hold) => Number(hold % 4 === 0));
    const balls = create_balls(1, [{ bones: new Uint8Array(16), places, weights }]);

    function look(goal: Vector): number | null {
        assert(goal.length === 3, 'the goal of the camera does not have 3 coordinates');

        const shot = { angle: 30, eye: [0, 10, 0], goal, shift: [0, 0] } as const;

        return find_depth(balls, read_planes(create_view(shot, 16 / 9), 1));
    }

    test('has the depth 0 when all corners are outside the picture', () => {
        const depth = look([5, 0, 5]);

        expect(depth).toBe(0);
    });

    test('has no depth when the camera looks up', () => {
        const depth = look([0.1, 30, 0.1]);

        expect(depth).toBeNull();
    });
});

describe('a stroke with its center outside the picture', () => {
    function look(width: number): number | null {
        assert(width > 0, 'the width of the stroke is not positive');

        const places = new Float32Array(INK_FIELDS);
        places.set([42, 10, 0, 0, 0, 1, 0, 1, 0, 0, 1, width]);

        const strokes = {
            bones: new Uint8Array(4),
            places,
            weights: Float32Array.of(1, 0, 0, 0),
            wide: FIELD_WIDTH,
        };

        const shot = { angle: 40, eye: [0, 10, 60], goal: [0, 10, 0], shift: [0, 0] } as const;

        return find_depth(create_balls(1, [strokes]), read_planes(create_view(shot, 16 / 9), 1));
    }

    test('has a depth when its edge is inside the picture', () => {
        const depth = look(9);

        expect(depth).toBeWithin(45, 60);
    });

    test('has no depth when its edge is outside the picture', () => {
        const depth = look(0.5);

        expect(depth).toBeNull();
    });
});

describe('a camera in front of two dancers', () => {
    async function find_depth(goal: Vector, flip: number): Promise<number | null> {
        assert(goal.length === 3, 'the goal of the camera does not have 3 coordinates');
        assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');

        const [cast] = await open('scenes/zero-copy/pair.bin');
        cast.settle(0);

        const shot = { angle: 40, eye: [0, 10, 60], goal, shift: [0, 0] } as const;

        return cast.find_depth(read_planes(create_view(shot, 16 / 9), flip));
    }

    test.each(FLIPS)('find_depth returns the distance of the dancers for flip %d', async (flip) => {
        const depth = await find_depth([0, 10 * flip, 0], flip);

        expect(depth).toBeWithin(30, 60);
    });

    test.each([
        ['backwards', [0, 10, 120]],
        ['to the left', [-60, 10, 40]],
        ['to the right', [60, 10, 40]],
        ['above the dancers', [0, 60, 20]],
        ['below the dancers', [0, -40, 20]],
    ] as const)('find_depth returns null when the camera looks %s', async (_, goal) => {
        const depth = await find_depth(goal, 1);

        expect(depth).toBeNull();
    });
});
