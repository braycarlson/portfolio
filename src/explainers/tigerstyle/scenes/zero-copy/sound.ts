import { clamp, smooth } from '@/explainers/engine/easing';
import {
    add,
    cross,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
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
    assert(ink !== null, 'there is no ink for the line');
    assert(words.last > words.first, 'the words have a beginning and an end');
    assert(from >= 0, 'a line starts at the needle');
    assert(Number.isFinite(to), 'a line ends somewhere');
    assert(is_vector(now.pull), 'whoever hears a line stands somewhere');
    assert(now.time >= 0, 'time ran backwards');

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
    assert(ink !== null, 'there is no ink for the thread');
    assert(road.long > 0, 'the thread goes nowhere');
    assert(thread.width > 0, 'a thread is thicker than nothing');
    assert(dash.to >= dash.from, 'a sound flies forwards');
    assert(now.time >= 0, 'time ran backwards');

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
    assert(typeof path === 'function', 'the road goes nowhere');
    assert(Number.isFinite(far), 'a walk goes some way');
    assert(Number.isFinite(aside), 'a wave swings to one side');
    assert(is_vector(eye), 'somebody looks from a place');

    const place = path(far);
    const way = normalize(subtract(path(far + 0.3), path(far - 0.3)));
    const across = cross(normalize(subtract(eye, place)), way);

    return add(place, scale(across, aside * length(across)));
}

export function read_bend(from: Vector, out: Vector, to: Vector, back: Vector): readonly Vector[] {
    assert(from.every(Number.isFinite), 'a thread starts somewhere');
    assert(out.every(Number.isFinite), 'a thread leaves in some direction');
    assert(to.every(Number.isFinite), 'a thread ends somewhere');
    assert(back.every(Number.isFinite), 'a thread arrives from some direction');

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
    assert(clock >= 0, 'time ran backwards');
    assert(starts >= 0, 'a phrase starts after the needle is down');
    assert(long > 0, 'a phrase takes some time');
    assert(pace > 0, 'a sound moves on');

    const late = clock % PHRASE - starts;

    return { from: Math.max(0, late - long) * pace, to: Math.max(0, late) * pace };
}

function read_place({ last, road }: Words, pull: Vector, far: number): Vector {
    assert(road.long > last, 'the line goes on after the words');
    assert(is_vector(pull), 'whoever hears a line stands somewhere');
    assert(Number.isFinite(far), 'a line leads somewhere');

    if (far <= last) return walk(road, far);

    const slack = length(pull);
    const share = clamp((far - last) / (PULLED + slack), 0, 1);
    const eased = smooth(0, 1, share);
    const [x, y, z] = scale(pull, eased);

    return add(walk(road, far - share * slack), [x, y + eased * (1 - eased) * slack * ARC, z]);
}
