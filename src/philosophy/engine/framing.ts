import { assert } from '@/assert';
import { clamp } from './easing';
import { MEASURES } from './measures';
import { count_from } from './path';
import { add, cross, dot, is_vector, scale, subtract, type Pair, type Vector } from './vector';
import type { StonePlace } from './stones';

const BAR_GAP = 12;
const CLOSE_STEPS = 24;
const DEPTH_MIN = 0.5;
const DISTANCE_MAX = 160;
const DISTANCE_MIN = 2;
const EDGE_MARGIN = 8;
const EVERYWHERE = Object.freeze({
    high: Infinity,
    left: -Infinity,
    low: -Infinity,
    right: Infinity,
});

const FIT_STEPS = 24;
const GUTTER = 28;
const MARGIN_SPARE = 32;
const ROOM_MIN = 80;
const ROOMY = 700;
const SIDE_SPARE = 800;
const STEP_BACK = 1.02;
const STEPS_BACK = 16;
const STONE_HALF = MEASURES.stone_half;

const [GLASS_X, GLASS_Y, GLASS_Z] = MEASURES.glass_center;

const BOWL: Reach = Object.freeze({
    left: [GLASS_X - MEASURES.glass_radius, GLASS_Y, GLASS_Z] as const,
    top: [GLASS_X, GLASS_Y, GLASS_Z - MEASURES.glass_radius] as const,
});

const FLIGHT: Reach = Object.freeze({
    left: [GLASS_X - 2.7, 3, GLASS_Z] as const,
    top: [GLASS_X, MEASURES.flight_top, GLASS_Z] as const,
});

export interface Angle {
    readonly fov: number;
    readonly pitch: number;
    readonly target: Vector;
    readonly yaw: number;
}

export interface Axes {
    readonly forward: Vector;
    readonly right: Vector;
    readonly up: Vector;
}

export interface Box {
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
    readonly top: number;
}

export interface CloseUp {
    readonly about: Vector;
    readonly flights?: boolean;
    readonly path: readonly Vector[];
    readonly wall: readonly Vector[];
    readonly zoom_max: number;
}

export interface Framing {
    readonly approach?: readonly StonePlace[];
    readonly landscape: Angle;
    readonly path: readonly Vector[];
    readonly portrait: Angle;
    readonly wall: readonly Vector[];
}

export interface Layout {
    readonly bar_bottom: number;
    readonly controls_top: number;
    readonly header: Box;
    readonly height: number;
    readonly script: Box;
    readonly width: number;
}

export interface Lens extends Angle {
    readonly distance: number;
    readonly shift: Pair;
    readonly zoom: number;
}

export interface View extends Rooms {
    readonly approach: Approach;
    readonly lens: Lens;
    readonly sky: Sky;
}

interface Anchor {
    readonly leaves: boolean;
    readonly point: Vector;
    readonly room: Room;
}

interface Approach {
    readonly edge: number;
    readonly floor: number;
    readonly stones: readonly StonePlace[];
}

interface Flat {
    readonly leaves: boolean;
    readonly room: Room;
    readonly x: number;
    readonly y: number;
}

interface Reach {
    readonly left: Vector;
    readonly top: Vector;
}

interface Room {
    readonly high: number;
    readonly left: number;
    readonly low: number;
    readonly right: number;
}

interface Rooms {
    readonly path_room: Room;
    readonly wall_room: Room;
}

interface Seen extends Anchor {
    readonly depth: number;
    readonly x: number;
    readonly y: number;
}

interface Sky {
    readonly beside_bar: number;
    readonly beside_header: number;
    readonly under_bar: number;
    readonly under_header: number;
}

export function axes_at(yaw: number, pitch: number): Axes {
    assert(Number.isFinite(yaw), 'the yaw is not finite');
    assert(Math.abs(pitch) < 90, 'the pitch is not between -90 and 90 degrees');

    const turn = yaw * Math.PI / 180;
    const dip = pitch * Math.PI / 180;
    const level = Math.cos(dip);
    const forward = [Math.sin(turn) * level, -Math.sin(dip), -Math.cos(turn) * level] as const;
    const right = [Math.cos(turn), 0, Math.sin(turn)] as const;

    return { forward, right, up: cross(right, forward) };
}

export function tall_at(fov: number): number {
    assert(fov > 0, 'the field of view is not positive');

    const tall = Math.tan(fov * Math.PI / 360);
    assert(tall > 0, 'the view height is not positive');

    return tall;
}

function angle_of({ landscape, portrait }: Framing, aspect: number): Angle {
    assert(is_vector(landscape.target, portrait.target), 'a camera target is not a valid vector');
    assert(aspect > 0, 'the aspect ratio is not positive');

    return aspect > 1 ? landscape : portrait;
}

function anchors_in(
    { path, wall }: { readonly path: readonly Vector[]; readonly wall: readonly Vector[] },
    { path_room, wall_room }: Rooms,
): readonly Anchor[] {
    assert(path.length + wall.length > 0, 'the path and the wall are empty');
    assert(path_room.left < path_room.right, 'the room for the path has no width');
    assert(wall_room.left < wall_room.right, 'the room for the wall has no width');

    return [
        ...path.map((point) => ({ leaves: false, point, room: path_room })),
        ...wall.map((point) => ({ leaves: false, point, room: wall_room })),
    ];
}

function clear_of(sky: Sky, { left, top }: Reach): readonly (readonly Anchor[])[] {
    assert(sky.beside_header > -1, 'the right side of the header is outside of the page');
    assert(is_vector(left), 'the leftmost point is not a valid vector');
    assert(is_vector(top), 'the topmost point is not a valid vector');

    return [
        [{ leaves: false, point: top, room: { ...EVERYWHERE, high: sky.under_header } }],
        [
            { leaves: false, point: top, room: { ...EVERYWHERE, high: sky.under_bar } },
            { leaves: false, point: left, room: { ...EVERYWHERE, left: sky.beside_header } },
        ],
    ];
}

function lead_in({ edge, floor, stones }: Approach, gone: number): readonly Anchor[] {
    assert(edge >= -1, 'the left edge is outside of the picture');
    assert(floor < 1, 'the floor is not below the top of the picture');
    assert(gone <= stones.length, 'the number of stones outside of the picture exceeds the total');

    const outside = stones.slice(0, gone).map(({ x, z }) => ({
        leaves: true,
        point: [x + STONE_HALF, MEASURES.stone_top, z + STONE_HALF] as const,
        room: { ...EVERYWHERE, right: edge },
    }));

    const inside = stones.slice(gone).map(({ x, z }) => ({
        leaves: false,
        point: [x - STONE_HALF, 0, z + STONE_HALF] as const,
        room: { ...EVERYWHERE, low: floor },
    }));

    return [...outside.slice(-1), ...inside.slice(0, 1)];
}

function see_from(angle: Angle, aspect: number, anchors: readonly Anchor[]): readonly Seen[] {
    assert(is_vector(angle.target), 'the camera target is not a valid vector');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(anchors.length > 0, 'the list of anchors is empty');

    const { forward, right, up } = axes_at(angle.yaw, angle.pitch);
    const tall = tall_at(angle.fov);

    return anchors.map(({ leaves, point, room }) => {
        const offset = subtract(point, angle.target);

        return {
            depth: dot(offset, forward),
            leaves,
            point,
            room,
            x: dot(offset, right) / (tall * aspect),
            y: dot(offset, up) / tall,
        };
    });
}

function slack_at(seen: readonly Seen[], distance: number): Room | null {
    assert(seen.length > 0, 'the list of anchors is empty');
    assert(distance > 0, 'the camera distance is not positive');

    const ahead = seen.filter(({ depth }) => depth + distance >= DEPTH_MIN);
    const behind = seen.filter(({ depth }) => depth + distance < DEPTH_MIN);

    if (behind.some(({ leaves }) => !leaves)) return null;

    const slack = {
        high: Math.min(...ahead.map(({ depth, room, y }) => room.high - y / (depth + distance))),
        left: Math.max(...ahead.map(({ depth, room, x }) => room.left - x / (depth + distance))),
        low: Math.max(...ahead.map(({ depth, room, y }) => room.low - y / (depth + distance))),
        right: Math.min(...ahead.map(({ depth, room, x }) => room.right - x / (depth + distance))),
    };

    if (slack.left > slack.right) return null;

    return slack.low <= slack.high ? slack : null;
}

function fit_lens(angle: Angle, aspect: number, anchors: readonly Anchor[]): Lens | null {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(anchors.length > 0, 'the list of anchors is empty');
    assert(is_vector(angle.target), 'the camera target is not a valid vector');

    const seen = see_from(angle, aspect, anchors);
    const kept = seen.filter(({ leaves }) => !leaves);
    let near = DISTANCE_MIN;
    let far = DISTANCE_MAX;

    for (let step = 0; step < FIT_STEPS; step += 1) {
        const middle = (near + far) / 2;

        if (slack_at(kept, middle)) {
            far = middle;
        } else {
            near = middle;
        }
    }

    for (let step = 0; step < STEPS_BACK; step += 1) {
        const distance = far * STEP_BACK ** step;
        const slack = slack_at(seen, distance);

        if (!slack) continue;

        const { high, left, low, right } = slack;

        return { ...angle, distance, shift: [(left + right) / 2, (low + high) / 2], zoom: 1 };
    }

    return null;
}

function room_in({ height, width }: Layout, box: Box): Room {
    assert(Math.min(height, width) > 0, 'the page size is not positive');
    assert(box.left < box.right, 'the box has no width');

    return {
        high: 1 - 2 * box.top / height,
        left: 2 * box.left / width - 1,
        low: 1 - 2 * box.bottom / height,
        right: 2 * box.right / width - 1,
    };
}

function side_of({ width }: Layout): number {
    assert(width > 0, 'the page width is not positive');

    const side = Math.max(20, width * 0.04);
    assert(side < width / 2, 'the margin is not less than half of the page width');

    return side;
}

function approach_in({ approach = [] }: Framing, layout: Layout): Approach {
    assert(approach.every(({ x, z }) => Number.isFinite(x + z)), 'a stone position is not finite');
    assert(Math.min(layout.width, layout.height) > 0, 'the page size is not positive');

    const { controls_top, header, height, script, width } = layout;
    const beside = script.left > header.left + GUTTER;
    const bottom = Math.min(controls_top - 12, beside ? height : script.top - 16);

    return {
        edge: 2 * (header.left - EDGE_MARGIN) / width - 1,
        floor: 1 - 2 * bottom / height,
        stones: approach,
    };
}

function sky_in({ bar_bottom, header, height, width }: Layout): Sky {
    assert(Math.min(height, width) > 0, 'the page size is not positive');
    assert(header.left < width / 2, 'the header does not start in the left half of the page');
    assert(bar_bottom < height, 'the bottom of the bar is outside of the page');

    return {
        beside_bar: 1 - 2 * header.left / width,
        beside_header: 2 * (header.right + GUTTER) / width - 1,
        under_bar: 1 - 2 * (bar_bottom + BAR_GAP) / height,
        under_header: 1 - 2 * (header.bottom + BAR_GAP) / height,
    };
}

function rooms_in(layout: Layout): readonly Room[] {
    assert(Math.min(layout.width, layout.height) > 0, 'the page size is not positive');

    const { bar_bottom, controls_top, header, height, script, width } = layout;
    const side = side_of(layout);
    const bottom = Math.min(height, script.top) - 16;
    const right = width - side;
    const above = Math.max(height * 0.05, bar_bottom + BAR_GAP);
    const under = header.bottom + Math.max(20, height * 0.035);
    const middle = { bottom, left: side, right, top: under };

    const corners = [
        { bottom: controls_top - 12, left: side, right: script.left - GUTTER, top: under },
        { bottom, left: header.right + GUTTER, right, top: above },
    ];

    const free = corners.filter((box) => {
        return Math.min(box.right - box.left, box.bottom - box.top) > ROOM_MIN;
    });

    return [middle, ...free].map((box) => room_in(layout, box));
}

function views_in(framing: Framing, layout: Layout, rooms: Rooms): readonly View[] {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(Math.min(layout.width, layout.height) > 0, 'the page size is not positive');
    assert(rooms.path_room.left < rooms.path_room.right, 'the room for the path has no width');
    assert(rooms.wall_room.left < rooms.wall_room.right, 'the room for the wall has no width');

    const aspect = layout.width / layout.height;
    const angle = angle_of(framing, aspect);
    const anchors = anchors_in(framing, rooms);
    const approach = approach_in(framing, layout);
    const sky = sky_in(layout);

    return count_from(0, approach.stones.length)
        .map((gone) => lead_in(approach, gone))
        .flatMap((lead) => clear_of(sky, FLIGHT).map((flight) => [...anchors, ...lead, ...flight]))
        .flatMap((around) => fit_lens(angle, aspect, around) ?? [])
        .map((lens) => ({ approach, lens, sky, ...rooms }));
}

function cost_of({ lens }: View, { path, wall }: Framing, { height, width }: Layout): number {
    assert(lens.distance > 0, 'the camera distance is not positive');
    assert(path.length + wall.length > 0, 'the path and the wall are empty');
    assert(Math.min(height, width) > 0, 'the page size is not positive');

    const aspect = width / height;
    const pull = 2 * Math.min(1, height / ROOMY, width / ROOMY);
    const anchors = [...path, ...wall].map((point) => ({ leaves: false, point, room: EVERYWHERE }));

    const across = see_from(lens, aspect, anchors).map(({ depth, x }) => {
        return x / (depth + lens.distance) + lens.shift[0];
    });

    const middle = (Math.min(...across) + Math.max(...across)) / 2;
    const cost = lens.distance * (1 + (pull * middle) ** 2);
    assert(Number.isFinite(cost), 'the cost of the view is not finite');

    return cost;
}

function clear_page(margin: number, [width, height]: Pair): Layout {
    assert(margin >= EDGE_MARGIN, 'the page margin is too small');
    assert(margin < width / 2, 'the page margin is not less than half of the page width');
    assert(height > 0, 'the page height is not positive');

    return {
        bar_bottom: 0,
        controls_top: height,
        header: { bottom: 0, left: margin, right: margin, top: 0 },
        height,
        script: { bottom: height, left: margin, right: width - margin, top: height },
        width,
    };
}

function search_view(framing: Framing, layout: Layout): View | null {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(Math.min(layout.width, layout.height) > 0, 'the page size is not positive');

    const aspect = layout.width / layout.height;
    const angle = angle_of(framing, aspect);
    const rooms = rooms_in(layout);

    const pairs = rooms
        .flatMap((path_room) => rooms.map((wall_room) => ({ path_room, wall_room })))
        .flatMap((pair) => {
            const nearest = fit_lens(angle, aspect, anchors_in(framing, pair));

            return nearest ? [{ nearest: nearest.distance, pair }] : [];
        })
        .sort((one, other) => one.nearest - other.nearest);

    let best: View | null = null;
    let cost = Infinity;

    for (const { nearest, pair } of pairs) {
        if (nearest >= cost) break;

        for (const view of views_in(framing, layout, pair)) {
            const cost_now = cost_of(view, framing, layout);

            if (cost_now >= cost) continue;

            best = view;
            cost = cost_now;
        }
    }

    return best;
}

function find_view_spare(framing: Framing, { height, width }: Layout): View {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(Math.min(width, height) > 0, 'the page size is not positive');

    const view = search_view(framing, clear_page(MARGIN_SPARE, [SIDE_SPARE, SIDE_SPARE]));
    assert(view !== null, 'no view fits on the page');

    const [across, along] = view.lens.shift;

    return { ...view, lens: { ...view.lens, shift: [across * height / width, along] } };
}

export function find_view(framing: Framing, layout: Layout): View {
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(Math.min(layout.width, layout.height) > 0, 'the page size is not positive');

    const { header, height, width } = layout;
    const { left } = header;

    if (left < EDGE_MARGIN) return find_view_spare(framing, layout);
    if (left >= width / 2) return find_view_spare(framing, layout);

    return search_view(framing, layout)
        ?? search_view(framing, clear_page(left, [width, height]))
        ?? find_view_spare(framing, layout);
}

function limits_at(spots: readonly Flat[], zoom: number): Room | null {
    assert(spots.length > 0, 'the list of anchors is empty');
    assert(zoom >= 1, 'the zoom is less than 1');

    const limits = {
        high: Math.min(...spots.map(({ room, y }) => room.high - y * zoom)),
        left: Math.max(...spots.map(({ room, x }) => room.left - x * zoom)),
        low: Math.max(...spots.map(({ room, y }) => room.low - y * zoom)),
        right: Math.min(...spots.map(({ room, x }) => room.right - x * zoom)),
    };

    if (limits.left > limits.right) return null;

    return limits.low <= limits.high ? limits : null;
}

function find_zoom(spots: readonly Flat[], zoom_max: number): number {
    assert(spots.length > 0, 'the list of anchors is empty');
    assert(zoom_max >= 1, 'the maximum zoom is less than 1');

    let zoom = 1;
    let limit = zoom_max;

    for (let step = 0; step < CLOSE_STEPS; step += 1) {
        const middle = (zoom + limit) / 2;

        if (limits_at(spots, middle)) {
            zoom = middle;
        } else {
            limit = middle;
        }
    }

    return zoom;
}

function zoom_to(
    view: View,
    wanted: CloseUp,
    aspect: number,
    around: readonly Anchor[],
): Lens | null {
    assert(view.lens.distance > 0, 'the camera distance is not positive');
    assert(wanted.zoom_max >= 1, 'the maximum zoom is less than 1');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(around.every(({ point }) => is_vector(point)), 'an anchor point is not a valid vector');

    const { lens } = view;
    const about = { leaves: false, point: wanted.about, room: view.path_room };
    const anchors = [about, ...anchors_in(wanted, view), ...around];

    const [center, ...spots] = see_from(lens, aspect, anchors)
        .filter(({ depth, leaves }) => !leaves || depth + lens.distance >= DEPTH_MIN)
        .map(({ depth, leaves, room, x, y }) => ({
            leaves,
            room,
            x: x / (depth + lens.distance),
            y: y / (depth + lens.distance),
        }));

    assert(center !== undefined, 'the center of the close up is missing');

    const nearest = find_zoom(spots.filter(({ leaves }) => !leaves), wanted.zoom_max);

    for (let step = 0; step < STEPS_BACK; step += 1) {
        const zoom = Math.max(1, nearest / STEP_BACK ** step);
        const limits = limits_at(spots, zoom);

        if (!limits) continue;

        const shift_x = lens.shift[0] + center.x * (1 - zoom);
        const shift_y = lens.shift[1] + center.y * (1 - zoom);

        return {
            ...lens,
            shift: [
                clamp(shift_x, limits.left, limits.right),
                clamp(shift_y, limits.low, limits.high),
            ],
            zoom,
        };
    }

    return null;
}

export function move_closer(view: View, wanted: CloseUp, aspect: number): Lens {
    assert(view.lens.distance > 0, 'the camera distance is not positive');
    assert(wanted.zoom_max >= 1, 'the maximum zoom is less than 1');
    assert(aspect > 0, 'the aspect ratio is not positive');

    const { approach, sky } = view;
    const reach = wanted.flights ? FLIGHT : BOWL;

    const past = {
        leaves: true,
        point: reach.left,
        room: { ...EVERYWHERE, left: sky.beside_bar },
    };

    const ways = [...clear_of(sky, reach), [past]];

    const lenses = count_from(0, approach.stones.length)
        .flatMap((gone) => ways.map((way) => [...lead_in(approach, gone), ...way]))
        .flatMap((around) => zoom_to(view, wanted, aspect, around) ?? []);

    return lenses.reduce((best, lens) => (lens.zoom > best.zoom ? lens : best), view.lens);
}

export function eye_at({ distance, pitch, target, yaw }: Lens): Vector {
    assert(distance > 0, 'the camera distance is not positive');
    assert(is_vector(target), 'the camera target is not a valid vector');
    assert(Number.isFinite(pitch + yaw), 'the pitch or the yaw is not finite');

    return add(target, scale(axes_at(yaw, pitch).forward, -distance));
}
