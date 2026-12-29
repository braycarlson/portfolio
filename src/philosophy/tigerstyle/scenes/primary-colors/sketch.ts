import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { at, distance, type Pair, type Vector } from '@/philosophy/engine/vector';
import { follow } from '../../engine/path';

const FILL_GAP = 0.62;
const FILL_LONG = 1.3;
const FILLS_FROM = 0.9;
const FLOOR = -1.18;
const LIFT_HIGH = 0.26;
const LIFT_SECONDS = 0.17;
const PACE = 5.4;
const SKETCH_FROM = 1.6;
const TALL = 1.55;
const WIDE = 0.80;

export const COLORS = 4;

type Spots = readonly Pair[];

interface Drawing {
    readonly fill: Spots;
    readonly from: number;
    readonly lines: readonly Spots[];
}

export interface Line {
    readonly from: number;
    readonly points: readonly Vector[];
    readonly until: number;
}

export interface Pen {
    readonly lifted: number;
    readonly place: Pair;
}

const PIANO: Drawing = Object.freeze({
    fill: [
        [0.06, 0.45], [0.16, 0.60], [0.28, 0.44], [0.36, 1.04], [0.50, 0.44], [0.58, 1.00],
        [0.72, 0.44], [0.80, 0.90], [0.93, 0.44], [1.00, 0.76], [1.10, 0.46], [1.19, 0.61],
    ],
    from: -2.10,
    lines: [
        [
            [0, 0.50], [0.10, 0.63], [0.60, 0.64], [1.16, 0.63], [1.25, 0.52],
            [1.14, 0.42], [0.55, 0.41], [0, 0.42], [0, 0.51],
        ],
        [[0.29, 0.64], [0.27, 1.12], [0.48, 1.10], [0.74, 0.98], [1.02, 0.80], [1.19, 0.64]],
        [[0.11, 0.41], [0.12, 0.20], [0.11, 0]],
        [[1.06, 0.41], [1.05, 0.20], [1.06, 0]],
    ],
} as const);

const BASS: Drawing = Object.freeze({
    fill: [
        [0.20, 0.06], [0.56, 0.12], [0.07, 0.20], [0.62, 0.30], [0.10, 0.38], [0.56, 0.48],
        [0.20, 0.58], [0.50, 0.66], [0.17, 0.74], [0.54, 0.82], [0.26, 0.92],
    ],
    from: -0.92,
    lines: [
        [
            [0.35, 0.99], [0.51, 0.93], [0.58, 0.79], [0.49, 0.62], [0.62, 0.44], [0.67, 0.21],
            [0.52, 0.03], [0.35, 0], [0.18, 0.03], [0.03, 0.21], [0.08, 0.44], [0.21, 0.62],
            [0.12, 0.79], [0.19, 0.93], [0.36, 0.99],
        ],
        [[0.35, 0.34], [0.35, 0.90], [0.34, 1.44], [0.40, 1.52], [0.46, 1.45], [0.40, 1.41]],
    ],
} as const);

const TRUMPET: Drawing = Object.freeze({
    fill: [
        [0.04, 0.55], [0.20, 0.66], [0.26, 0.38], [0.38, 0.70], [0.48, 0.36], [0.58, 0.70],
        [0.70, 0.38], [0.84, 0.66], [1.00, 0.50], [1.12, 0.74], [1.19, 0.44], [1.24, 0.76],
    ],
    from: -0.16,
    lines: [
        [
            [0, 0.60], [0.50, 0.61], [0.96, 0.61], [1.14, 0.69], [1.27, 0.88],
            [1.28, 0.60], [1.26, 0.32], [1.13, 0.47], [0.94, 0.53],
        ],
        [[0.26, 0.60], [0.16, 0.48], [0.26, 0.34], [0.72, 0.34], [0.84, 0.46], [0.74, 0.58]],
        [[0.38, 0.32], [0.39, 0.56], [0.38, 0.82]],
        [[0.50, 0.32], [0.51, 0.56], [0.50, 0.83]],
        [[0.62, 0.32], [0.63, 0.56], [0.62, 0.82]],
    ],
} as const);

const DRUMS: Drawing = Object.freeze({
    fill: [
        [0.50, 0.10], [0.92, 0.12], [0.42, 0.26], [1.02, 0.30], [0.40, 0.42], [1.00, 0.46],
        [0.46, 0.58], [0.88, 0.64], [0.36, 0.76], [0.62, 0.80], [0.32, 0.90], [0.60, 0.95],
    ],
    from: 0.98,
    lines: [
        [
            [0.71, 0.70], [0.98, 0.58], [1.06, 0.36], [0.95, 0.12], [0.71, 0.02],
            [0.47, 0.12], [0.36, 0.36], [0.45, 0.58], [0.72, 0.70],
        ],
        [[0.30, 0.94], [0.64, 1.00], [0.62, 0.76], [0.32, 0.70], [0.29, 0.94]],
        [[0, 1.13], [0.22, 1.19], [0.44, 1.21]],
        [[0.21, 1.18], [0.17, 0.60], [0.13, 0.02]],
        [[1.02, 1.24], [1.22, 1.20], [1.42, 1.10]],
        [[1.21, 1.19], [1.23, 0.60], [1.27, 0.02]],
    ],
} as const);

const DRAWINGS = Object.freeze([PIANO, BASS, TRUMPET, DRUMS] as const);

function read_place(from: number, [x, y]: Pair): Vector {
    assert(Number.isFinite(from), 'the start position is not finite');
    assert(Number.isFinite(x + y), 'the position is not finite');

    const place: Vector = [from + x * WIDE, FLOOR + y * TALL, 0];
    assert(Math.abs(place[0]) < 2.6, 'the drawing is outside the napkin');

    return place;
}

function plan(): readonly Line[] {
    const lines: Line[] = [];
    let clock = SKETCH_FROM;

    for (const { from, lines: drawn } of DRAWINGS) {
        for (const spots of drawn) {
            const points = Object.freeze(spots.map((spot) => read_place(from, spot)));
            const size = points.slice(1).reduce((sum, point, index) => (
                sum + distance(at(points, index), point)
            ), 0);
            const until = clock + size / PACE;
            lines.push(Object.freeze({ from: clock, points, until }));
            clock = until + LIFT_SECONDS;
        }
    }

    return Object.freeze(lines);
}

export const LINES = plan();

export const FILLS: readonly Line[] = Object.freeze(DRAWINGS.map(({ fill, from }, index) => {
    const start = FILLS_FROM + index * (FILL_LONG + FILL_GAP);

    return Object.freeze({
        from: start,
        points: Object.freeze(fill.map((spot) => read_place(from, spot))),
        until: start + FILL_LONG,
    });
}));

export function read_pen(lines: readonly Line[], clock: number, home: Pair): Pen {
    assert(lines.length > 0, 'the list of lines is empty');
    assert(clock >= 0, 'the clock is negative');
    assert(home.length === 2, 'the home position does not have 2 coordinates');

    const index = lines.findIndex(({ until }) => clock < until);
    const last = at(lines, lines.length - 1);

    if (index < 0) return move(read_end(last), home, smooth(0.05, 0.9, clock - last.until), 1);

    const line = at(lines, index);

    if (clock >= line.from) {
        const [x, y] = follow(line.points, read_share(line, clock));

        return { lifted: 0, place: [x, y] };
    }

    const [x, y] = at(line.points, 0);
    const before = lines[index - 1];
    const start = before?.until ?? line.from - 0.8;
    const share = smooth(start, line.from, clock);

    return move(before ? read_end(before) : home, [x, y], share, before ? 0 : 1 - share);
}

export function read_share({ from, until }: Line, clock: number): number {
    assert(until > from, 'the duration of the line is not positive');
    assert(clock >= 0, 'the clock is negative');

    const share = Math.min(1, Math.max(0, (clock - from) / (until - from)));
    assert(share <= 1, 'the share is greater than 1');

    return share;
}

function move(from: Pair, to: Pair, share: number, rested: number): Pen {
    assert(from.length === to.length, 'the numbers of coordinates differ');
    assert(share >= 0, 'the share is negative');
    assert(rested >= 0, 'the rest factor is negative');

    return {
        lifted: Math.sin(Math.PI * share) * LIFT_HIGH + rested * share * LIFT_HIGH,
        place: [mix(from[0], to[0], share), mix(from[1], to[1], share)],
    };
}

function read_end({ points }: Line): Pair {
    assert(points.length > 1, 'the line has fewer than 2 points');

    const [x, y] = at(points, points.length - 1);
    assert(Number.isFinite(x + y), 'the end position is not finite');

    return [x, y];
}
