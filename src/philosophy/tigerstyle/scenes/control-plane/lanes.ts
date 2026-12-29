import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    cross,
    is_vector,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { read_swell } from '../../band/score';
import { survey, walk, type Road } from '../../engine/path';
import { PLAYERS } from './parts';
import type { Bell } from '../../band/music';
import type { Ink } from '../../engine/ink';
import type { Flight } from './score';

export const NOTES_MOST = 200;

const BEAM_LONG = 6.5;
const FACING: Vector = Object.freeze([0, 0, 1] as const);
const HEAD_FIRST = 0.8;
const HEAD_LONG = 0.42;
const HEAD_TALL = 0.62;
const LANE_APART = 1.70;
const LANE_LOW = 20.0;
const LANE_TURN = 9;
const LANE_WIDE = 1.55;
const LEFT = -56;
const PITCH_STEP = 0.075;
const PLACES = 150;
const RISE = 5;
const STEM_TALL = 1.25;
const STRETCHES = 8;
const TONE_INK = 7;
const TONES = Object.freeze([1, 6, 1, 6] as const);
const WIDE_FROM = 3.4;

interface Head {
    readonly far: number;
    readonly top: Vector;
}

export function paint_lane(ink: Ink, road: Road, flight: Flight, player: number): void {
    assert(ink !== null, 'the ink is null');
    assert(road.long > 0, 'the length of the road is not positive');
    assert(flight.to >= flight.from, 'the flight ends before its start');
    assert(player < PLAYERS, 'the player index is out of range');

    const from = Math.min(flight.from, road.long);
    const to = Math.min(flight.to, road.long);

    ink.level(`lane_${player}`, {
        even: 0.35,
        light: 0.92,
        slide: from - flight.to,
    });

    if (to - from < 0.1) return;

    ink.lay({
        facing: FACING,
        group: player,
        seed: 0.21 + player * 0.19,
        tone: at(TONES, player),
        width: LANE_WIDE,
    }, (share) => (
        walk(road, mix(from, to, share))
    ), (share) => {
        const far = mix(from, to, share);

        return mix(0.36, 1, smooth(0, WIDE_FROM, far)) * read_wide(flight, far);
    });
}

export function paint_notes(ink: Ink, road: Road, flight: Flight, player: number): void {
    assert(ink !== null, 'the ink is null');
    assert(road.long > 0, 'the length of the road is not positive');
    assert(flight.to >= flight.from, 'the flight ends before its start');
    assert(player < PLAYERS, 'the player index is out of range');

    const middle = flight.notes.reduce((sum, { pitch }) => sum + pitch, 0) / flight.notes.length;
    let ahead: Head | null = null;

    for (const note of flight.notes) {
        const far = flight.to - note.from * flight.pace - HEAD_FIRST;

        if (far < Math.max(HEAD_FIRST, flight.from)) break;
        if (far > road.long - 1) continue;

        const head: Head = { far, top: paint_note(ink, road, far, note.pitch - middle) };

        if (ahead === null) {
            ahead = head;
        } else if (ahead.far - far < BEAM_LONG) {
            paint_beam(ink, ahead.top, head.top);
            ahead = null;
        } else {
            ahead = head;
        }
    }
}

function paint_beam(ink: Ink, from: Vector, to: Vector): void {
    assert(ink !== null, 'the ink is null');
    assert(from.length === 3, 'the start position does not have 3 coordinates');
    assert(to.length === 3, 'the end position does not have 3 coordinates');

    ink.lay({
        facing: FACING,
        group: 0,
        seed: 0.4,
        tone: TONE_INK,
        width: 0.28,
    }, (share) => mix_vector(from, to, share));
}

function paint_note(ink: Ink, road: Road, far: number, high: number): Vector {
    assert(ink !== null, 'the ink is null');
    assert(road.long > 0, 'the length of the road is not positive');
    assert(Number.isFinite(far), 'the distance of the note is not finite');
    assert(Number.isFinite(high), 'the height of the note is not finite');

    const place = walk(road, far);
    const way = normalize(subtract(walk(road, far + 0.3), walk(road, far - 0.3)));
    const up = normalize(cross(way, FACING));
    const head = add(place, add(scale(up, high * PITCH_STEP - 0.25), [0, 0, 0.09]));
    const foot = add(head, scale(way, HEAD_LONG * -0.8));
    const top = add(foot, scale(up, STEM_TALL));
    const seed = far % 1;

    ink.lay({
        facing: FACING,
        group: 0,
        seed,
        tone: TONE_INK,
        width: HEAD_TALL,
    }, (share) => add(head, add(
        scale(way, mix(-HEAD_LONG, HEAD_LONG, share)),
        scale(up, mix(0.12, -0.12, share)),
    )), (share) => (
        Math.sqrt(1.04 - (share * 2 - 1) ** 2)
    ));

    ink.lay({
        facing: FACING,
        group: 0,
        seed,
        tone: TONE_INK,
        width: 0.15,
    }, (share) => mix_vector(foot, top, share));

    return top;
}

export function read_lane({ out, place }: Bell, spot: Vector, player: number, time: number): Road {
    assert(out.length === 3, 'the bell direction does not have 3 coordinates');
    assert(place.length === 3, 'the bell position does not have 3 coordinates');
    assert(spot.length === 3, 'the player position does not have 3 coordinates');
    assert(player < PLAYERS, 'the player index is out of range');
    assert(Number.isFinite(time), 'the time is not finite');

    const [x, , z] = spot;
    const high = LANE_LOW + player * LANE_APART;
    const turned: Vector = [x - LANE_TURN, high + read_wave(x - LANE_TURN, time), z - 2.2];
    const from = subtract(place, scale(out, 0.5));
    const lift = add(place, [-2.4, 3.4, 1.6]);
    const bend = add(turned, [3.6, 0.1, 1.6]);
    const rise = Array.from({ length: RISE + 1 }, (_, index) => (
        read_curve(from, lift, bend, turned, index / RISE)
    ));
    const rest = Array.from({ length: STRETCHES }, (_, index): Vector => {
        const share = (index + 1) / STRETCHES;
        const across = mix(x - LANE_TURN, LEFT, share);

        return [across, high + read_wave(across, time), mix(z - 2.2, -7.5, share)];
    });

    return survey([...rise, ...rest], PLACES);
}

function read_curve(from: Vector, lift: Vector, bend: Vector, to: Vector, share: number): Vector {
    assert(is_vector(from, lift, bend, to), 'a control point of the curve is not a valid vector');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

    const rest = 1 - share;
    const near = add(scale(from, rest ** 3), scale(lift, 3 * rest ** 2 * share));

    return add(near, add(scale(bend, 3 * rest * share ** 2), scale(to, share ** 3)));
}

function read_wide({ notes, pace, to }: Flight, far: number): number {
    assert(notes.length <= NOTES_MOST, 'the flight has too many notes');
    assert(pace > 0, 'the pace of the flight is not positive');
    assert(to >= 0, 'the end of the flight is negative');
    assert(far >= 0, 'the distance is negative');

    return mix(0.62, 1, read_swell({ every: 0, items: notes }, (to - far) / pace));
}

function read_wave(across: number, time: number): number {
    assert(Number.isFinite(across), 'the horizontal position is not finite');
    assert(Number.isFinite(time), 'the time is not finite');

    const high = 0.5 * Math.sin(across * 0.2 + time * 2.3);
    assert(Math.abs(high) <= 0.5, 'the wave height is not between -0.5 and 0.5');

    return high;
}
