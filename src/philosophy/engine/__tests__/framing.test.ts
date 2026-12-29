import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { is_inside, look_through, project } from '../camera';
import { MEASURES } from '../measures';
import { create_row } from '../path';
import { create_random, type Random } from '../random';
import { add, at, normalize, scale, type Pair, type Vector } from '../vector';
import {
    find_view,
    move_closer,
    type CloseUp,
    type Framing,
    type Layout,
    type Lens,
    type View,
} from '../framing';

const CASES = Object.freeze(Array.from({ length: 60 }, (_, index) => index + 1));
const FLIGHT_TOP: Vector = Object.freeze([20.4, MEASURES.flight_top, 0] as const);
const FLIGHT_LEFT: Vector = Object.freeze([17.7, 3, 0] as const);
const GRID = Object.freeze(Array.from({ length: 101 }, (_, index) => -2 + 0.04 * index));
const NEARER = 0.95;
const RIM_LEFT: Vector = Object.freeze([19.355, 2.1, 0] as const);
const RIM_TOP: Vector = Object.freeze([20.4, 2.1, -1.045] as const);
const ROOM = 34;
const TINY = 1e-6;

type Room = View['path_room'];

const SIZES = Object.freeze([
    [390, 844],
    [844, 390],
    [1024, 768],
    [1440, 900],
    [1920, 963],
] as const);

interface Clearing {
    readonly beside: number;
    readonly kept: readonly { readonly room: Room; readonly spot: Pair }[];
    readonly left: number;
    readonly outside: number;
    readonly top: number;
    readonly under_bar: number;
    readonly under_header: number;
}

interface Sight {
    readonly left: Vector;
    readonly lens: Lens;
    readonly path: readonly Vector[];
    readonly past: boolean;
    readonly top: Vector;
    readonly wall: readonly Vector[];
}

function create_close_up({ path }: Framing, random: Random): CloseUp {
    assert(path.length > 0, 'the path of the framing is empty');
    assert(typeof random === 'function', 'the random source is not a function');

    const about = at(path, Math.floor(random() * path.length));

    return {
        about,
        flights: random() < 0.5,
        path: [about],
        wall: [add(about, [1 + random(), random(), random()])],
        zoom_max: 1.2 + 2 * random(),
    };
}

function create_framing(random: Random): Framing {
    assert(typeof random === 'function', 'the random source is not a function');

    const angle = {
        fov: 30 + 15 * random(),
        pitch: 8 + 30 * random(),
        target: [10, 1, 0],
        yaw: 80 * random() - 20,
    } as const;

    return {
        landscape: angle,
        path: Array.from({ length: 5 }, () => pick_spot(random)),
        portrait: angle,
        wall: [],
    };
}

function create_layout([width, height]: readonly [number, number], random: Random): Layout {
    assert(Math.min(width, height) > 0, 'the page size is not positive');
    assert(typeof random === 'function', 'the random source is not a function');

    const wide = width > height;
    const left = Math.max(24, 0.04 * width);
    const right = width - left;
    const head = height * (0.2 + 0.06 * random());
    const foot = height - (wide ? 72 : 118);

    return {
        bar_bottom: 44 + 0.03 * height,
        controls_top: foot,
        header: {
            bottom: head,
            left,
            right: wide ? width * (0.3 + 0.2 * random()) : right,
            top: 40,
        },
        height,
        script: {
            bottom: foot - 10,
            left: wide ? width * (0.52 + 0.08 * random()) : left,
            right,
            top: height * (0.62 + 0.12 * random()),
        },
        width,
    };
}

function create_layout_full(size: readonly [number, number], random: Random): Layout {
    assert(Math.min(...size) > 0, 'the page size is not positive');
    assert(typeof random === 'function', 'the random source is not a function');

    const [width] = size;
    const layout = create_layout(size, random);
    const { header, script } = layout;
    const { bottom, left } = header;

    return {
        ...layout,
        header: { ...header, right: width - left },
        script: { ...script, left, top: bottom },
    };
}

function find_bounds(framing: Framing, layout: Layout): Pair {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(Math.min(layout.height, layout.width) > 0, 'the page size is not positive');

    const look = look_through(find_view(framing, layout).lens, layout.width / layout.height);
    const spots = framing.path.map((spot) => project(look, spot));

    return [
        Math.max(...spots.map(([x]) => Math.abs(x))),
        Math.max(...spots.map(([, y]) => Math.abs(y))),
    ];
}

function find_clearing(sight: Sight, view: View, layout: Layout): Clearing {
    assert(sight.lens.distance > 0, 'the camera distance is not positive');
    assert(view.path_room.left < view.path_room.right, 'the room for the path has no width');
    assert(Math.min(layout.height, layout.width) > 0, 'the page size is not positive');

    const { bar_bottom, header, height, width } = layout;
    const look = look_through({ ...sight.lens, shift: [0, 0] }, width / height);
    const rooms = [view.path_room, view.wall_room];

    return {
        beside: 2 * (header.right + ROOM) / width - 1,
        kept: [sight.path, sight.wall].flatMap((spots, room) => spots.map((spot) => {
            return { room: at(rooms, room), spot: project(look, spot) };
        })),
        left: project(look, sight.left)[0],
        outside: sight.past ? 1 - 2 * (header.left - ROOM) / width : Infinity,
        top: project(look, sight.top)[1],
        under_bar: 1 - 2 * (bar_bottom + ROOM) / height,
        under_header: 1 - 2 * (header.bottom + ROOM) / height,
    };
}

function is_clear(clearing: Clearing, [x, y]: Pair): boolean {
    assert(clearing.kept.length > 0, 'the list of projected points is empty');
    assert(Number.isFinite(x + y), 'the shift is not finite');

    const { beside, kept, left, outside, top, under_bar, under_header } = clearing;

    const inside = kept.every(({ room, spot }) => {
        const across = spot[0] + x;
        const along = spot[1] + y;

        return across >= room.left && across <= room.right
            && along >= room.low && along <= room.high;
    });

    const beside_title = left + x >= beside && top + y <= under_bar;

    if (!inside) return false;

    return [top + y <= under_header, beside_title, left + x >= outside].includes(true);
}

function middle_of(framing: Framing, lens: Lens, aspect: number): number {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(lens.distance > 0, 'the camera distance is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');

    const look = look_through({ ...lens, shift: [0, 0] }, aspect);
    const across = framing.path.map((spot) => project(look, spot)[0]);
    const middle = (Math.min(...across) + Math.max(...across)) / 2;
    assert(Number.isFinite(middle), 'the middle of the path is not finite');

    return middle;
}

function pick_spot(random: Random): Vector {
    assert(typeof random === 'function', 'the random source is not a function');

    return [20 * random(), 4 * random(), 8 * random() - 4];
}

describe.each(SIZES)('a picture %d wide and %d high', (width, height) => {
    const aspect = width / height;

    test.each(CASES)('find_view places the path inside path_room, case %d', (seed) => {
        const random = create_random(seed);
        const framing = create_framing(random);
        const { lens, path_room } = find_view(framing, create_layout([width, height], random));
        const look = look_through(lens, aspect);

        for (const spot of framing.path) {
            const [x, y] = project(look, spot);

            expect(x).toBeGreaterThan(path_room.left - TINY);
            expect(x).toBeLessThan(path_room.right + TINY);
            expect(y).toBeGreaterThan(path_room.low - TINY);
            expect(y).toBeLessThan(path_room.high + TINY);
        }
    });

    test.each(CASES)('a closer view does not fit or is less centered, case %d', (seed) => {
        const random = create_random(seed);
        const framing = create_framing(random);
        const layout = create_layout([width, height], random);
        const view = find_view(framing, layout);
        const off = Math.abs(middle_of(framing, view.lens, aspect) + view.lens.shift[0]);
        const lens = { ...view.lens, distance: NEARER * view.lens.distance };

        const clearing = find_clearing({
            left: FLIGHT_LEFT,
            lens,
            past: false,
            path: framing.path,
            top: FLIGHT_TOP,
            wall: [],
        }, view, layout);

        const middle = middle_of(framing, lens, aspect);
        const central = GRID.filter((x) => Math.abs(middle + x) <= off);

        expect(central.some((x) => GRID.some((y) => is_clear(clearing, [x, y])))).toBe(false);
    });

    test.each(CASES)('move_closer uses the largest zoom that fits, case %d', (seed) => {
        const random = create_random(seed);
        const framing = create_framing(random);
        const layout = create_layout([width, height], random);
        const view = find_view(framing, layout);
        const wanted = create_close_up(framing, random);
        const lens = move_closer(view, wanted, aspect);
        const [left, top] = wanted.flights ? [FLIGHT_LEFT, FLIGHT_TOP] : [RIM_LEFT, RIM_TOP];
        const { path, wall } = wanted;
        const nearer = { ...lens, zoom: 1.05 * lens.zoom };

        expect(lens.zoom).toBeGreaterThanOrEqual(1);
        expect(lens.zoom).toBeLessThanOrEqual(wanted.zoom_max);

        if (lens !== view.lens) {
            const look = look_through(lens, aspect);
            const [x, y] = project(look, wanted.about);

            expect(x).toBeGreaterThan(view.path_room.left - TINY);
            expect(x).toBeLessThan(view.path_room.right + TINY);
            expect(y).toBeGreaterThan(view.path_room.low - TINY);
            expect(y).toBeLessThan(view.path_room.high + TINY);
        }

        if (nearer.zoom > wanted.zoom_max) return;

        const sight = { left, lens: nearer, past: true, path, top, wall };
        const clearing = find_clearing(sight, view, layout);

        expect(GRID.some((x) => GRID.some((y) => is_clear(clearing, [x, y])))).toBe(false);
    });

    test.each(CASES)('each stone is left of the margin or above the floor, case %d', (seed) => {
        const random = create_random(seed);
        const angle = { ...create_framing(random).landscape, yaw: 10 + 50 * random() };
        const row = create_row(-6 * random(), 2 * random(), 10);
        const path = [[8, 0, 0], [21.4, 3.2, 0], [19.4, 3.2, 0]] as const;
        const framing = { approach: row, landscape: angle, path, portrait: angle, wall: [] };
        const layout = create_layout([width, height], random);
        const { controls_top, header, script } = layout;
        const floor = width > height ? controls_top : script.top;
        const look = look_through(find_view(framing, layout).lens, aspect);

        for (const { x, z } of row) {
            const corners = [-0.55, 0.55].flatMap((far) => [-0.55, 0.55].map((near) => {
                return project(look, [x + far, 0.13, z + near]);
            }));

            const right = Math.max(...corners.map(([across]) => (across + 1) * width / 2));
            const bottom = Math.max(...corners.map(([, along]) => (1 - along) * height / 2));

            expect(right <= header.left || bottom <= floor).toBe(true);
        }
    });
});

describe('find_view with text that fills the window', () => {
    test.each(CASES)('the path is inside the picture, case %d', (seed) => {
        const random = create_random(seed);
        const framing = create_framing(random);
        const size = [260 + 240 * random(), 150 + 150 * random()] as const;
        const [x, y] = find_bounds(framing, create_layout_full(size, random));

        expect(Math.max(x, y)).toBeLessThan(1 + TINY);
    });

    test.each([
        [1, 1],
        [200, 900],
        [320, 400],
        [500, 60],
        [1900, 30],
        [1900, 100],
    ])('the path is inside a picture of %d by %d', (width, height) => {
        const bounds = CASES.flatMap((seed) => {
            const random = create_random(seed);
            const framing = create_framing(random);

            return find_bounds(framing, create_layout_full([width, height], random));
        });

        expect(Math.max(...bounds)).toBeLessThan(1 + TINY);
    });

    test.each([
        [1, 900],
        [40, 900],
        [100, 900],
    ])('the path is inside the height of a picture of %d by %d', (width, height) => {
        const bounds = CASES.map((seed) => {
            const random = create_random(seed);
            const framing = create_framing(random);

            return find_bounds(framing, create_layout_full([width, height], random))[1];
        });

        expect(Math.max(...bounds)).toBeLessThan(1 + TINY);
    });
});

describe('find_view on a hidden page', () => {
    test.each(CASES)('the path is inside the picture, case %d', (seed) => {
        const box = { bottom: 0, left: 0, right: 0, top: 0 };
        const page = { bar_bottom: 0, controls_top: 0, header: box, script: box };
        const framing = create_framing(create_random(seed));
        const [x, y] = find_bounds(framing, { ...page, height: 1, width: 1 });

        expect(Math.max(x, y)).toBeLessThan(1 + TINY);
    });
});

describe('is_inside', () => {
    test.each(CASES)('returns true only for a fully visible ball, case %d', (seed) => {
        const random = create_random(seed);
        const framing = create_framing(random);
        const [width, height] = at(SIZES, seed % SIZES.length);
        const { lens } = find_view(framing, create_layout([width, height], random));
        const look = look_through(lens, width / height);
        const size = 0.93;

        for (let guard = 0; guard < 12; guard += 1) {
            const spot = pick_spot(random);

            const outline = Array.from({ length: 500 }, () => {
                const way = normalize([random() - 0.5, random() - 0.5, random() - 0.5]);

                return project(look, add(spot, scale(way, size)));
            });

            const reach = Math.max(...outline.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
            const inside = is_inside(look, spot, size);

            if (reach > 1) expect(inside).toBe(false);
            if (reach < 0.97) expect(inside).toBe(true);
        }
    });
});
