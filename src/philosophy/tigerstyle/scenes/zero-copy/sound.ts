import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import {
    add,
    cross,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { walk, type Road } from '../../engine/path';
import type { Ink } from '../../engine/ink';

export const PHRASE = 9.4;

const ARC = 0.64;
const FLOWS = 11;
const LOOSE = 9;
const PULLED = 14;

export interface Dash {
    readonly from: number;
    readonly to: number;
}

export interface Moment {
    readonly eye: Vector;
    readonly pull: Vector;
    readonly time: number;
}

export interface Thread {
    readonly dim: number;
    readonly group: number;
    readonly high: number;
    readonly tone: number;
    readonly width: number;
}

export interface Words {
    readonly first: number;
    readonly last: number;
    readonly road: Road;
}

type Path = (far: number) => Vector;

export function paint_line(ink: Ink, words: Words, { from, to }: Dash, now: Moment): void {
    assert(ink !== null, 'the ink is null');
    assert(words.last > words.first, 'the words do not end after their start');
    assert(from >= 0, 'the start of the line is negative');
    assert(Number.isFinite(to), 'the end of the line is not finite');
    assert(is_vector(now.pull), 'the pull is not a valid vector');
    assert(now.time >= 0, 'the time is negative');

    const { eye, pull, time } = now;
    const { first, last, road } = words;
    const head = Math.min(to, road.long + length(pull));

    if (head - from < 0.5) return;

    ink.lay({ eye, group: 0, seed: 0.4, tone: 0, width: 0.42 }, (share) => {
        const far = from + share * (head - from);
        const before = 1 - smooth(first - LOOSE, first, far);
        const after = smooth(last, last + LOOSE, far);
        const loose = 0.05 + (before * 0.42 + after * 0.20) * smooth(0, 4, far);
        const wave = Math.sin(far * 1.25 - time * FLOWS) + Math.sin(far * 2.3 - time * 15) * 0.4;

        const place = drift((spot) => read_place(words, pull, spot), far, wave * loose, eye);

        return add(place, [0, 0, share * 0.5]);
    });
}

export function paint_thread(ink: Ink, road: Road, thread: Thread, dash: Dash, now: Moment): void {
    assert(ink !== null, 'the ink is null');
    assert(road.long > 0, 'the length of the road is not positive');
    assert(thread.width > 0, 'the thread width is not positive');
    assert(dash.to >= dash.from, 'the dash ends before its start');
    assert(now.time >= 0, 'the time is negative');

    const { eye, time } = now;
    const [tail, head] = [clamp(dash.from, 0, road.long), clamp(dash.to, 0, road.long)];

    if (head - tail < 0.6) return;

    ink.lay({
        eye,
        group: thread.group,
        seed: 0.3 + thread.group * 0.2,
        tone: thread.tone,
        width: thread.width,
    }, (share) => {
        const far = tail + (head - tail) * share;
        const ends = smooth(0, 3, far) * (1 - smooth(road.long - 3, road.long, far));
        const wave = Math.sin(far * 1.1 - time * FLOWS) + Math.sin(far * 2.0 - time * 16) * 0.3;

        return drift((spot) => walk(road, spot), far, wave * thread.high * ends, eye);
    });
}

function drift(path: Path, far: number, aside: number, eye: Vector): Vector {
    assert(typeof path === 'function', 'the path is not a function');
    assert(Number.isFinite(far), 'the distance is not finite');
    assert(Number.isFinite(aside), 'the sideways offset is not finite');
    assert(is_vector(eye), 'the eye position is not a valid vector');

    const place = path(far);
    const way = normalize(subtract(path(far + 0.3), path(far - 0.3)));
    const across = cross(normalize(subtract(eye, place)), way);

    return add(place, scale(across, aside * length(across)));
}

export function read_bend(from: Vector, out: Vector, to: Vector, back: Vector): readonly Vector[] {
    assert(from.every(Number.isFinite), 'the start position is not finite');
    assert(out.every(Number.isFinite), 'the start direction is not finite');
    assert(to.every(Number.isFinite), 'the end position is not finite');
    assert(back.every(Number.isFinite), 'the end direction is not finite');

    const [second, third] = [add(from, out), add(to, back)];

    return Array.from({ length: 24 }, (_, index) => {
        const share = index / 23;
        const left = 1 - share;

        return add(
            add(scale(from, left ** 3), scale(second, 3 * left ** 2 * share)),
            add(scale(third, 3 * left * share ** 2), scale(to, share ** 3)),
        );
    });
}

export function read_dash(clock: number, starts: number, long: number, pace: number): Dash {
    assert(clock >= 0, 'the clock is negative');
    assert(starts >= 0, 'the start time of the phrase is negative');
    assert(long > 0, 'the duration of the phrase is not positive');
    assert(pace > 0, 'the pace is not positive');

    const late = clock % PHRASE - starts;

    return { from: Math.max(0, late - long) * pace, to: Math.max(0, late) * pace };
}

function read_place({ last, road }: Words, pull: Vector, far: number): Vector {
    assert(road.long > last, 'the road does not extend past the words');
    assert(is_vector(pull), 'the pull is not a valid vector');
    assert(Number.isFinite(far), 'the distance is not finite');

    if (far <= last) return walk(road, far);

    const slack = length(pull);
    const share = clamp((far - last) / (PULLED + slack), 0, 1);
    const eased = smooth(0, 1, share);
    const [x, y, z] = scale(pull, eased);

    return add(walk(road, far - share * slack), [x, y + eased * (1 - eased) * slack * ARC, z]);
}
