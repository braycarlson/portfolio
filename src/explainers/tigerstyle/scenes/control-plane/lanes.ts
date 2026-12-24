import { mix, mix_vector, smooth } from '@/explainers/engine/easing';
import {
    add,
    at,
    cross,
    is_vector,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { read_noise } from '../../engine/noise';
import { survey, walk, type Road } from '../../engine/path';
import { PLAYERS, type Flight } from './score';
import type { Bell } from '../../band/music';
import type { Ink } from '../../engine/ink';

export const NOTES_MOST = 600;

const BEAM_EVERY = 3;
const FACING: Vector = Object.freeze([0, 0, 1] as const);
const LANE_APART = 1.70;
const LANE_LOW = 20.0;
const LANE_TURN = 9;
const LANE_WIDE = 1.55;
const LEFT = -56;
const NOTE_APART = 2.05;
const NOTE_FIRST = 1.5;
const PLACES = 150;
const RISE = 5;
const STRETCHES = 8;
const TONE_INK = 7;
const TONES = Object.freeze([1, 6, 1, 6] as const);
const WIDE_FROM = 3.4;

export function paint_lane(ink: Ink, road: Road, flight: Flight, player: number): void {
    assert(ink !== null, 'there is no ink');
    assert(road.long > 0, 'the road goes nowhere');
    assert(flight.to >= flight.from, 'a sound flies forwards');
    assert(player < PLAYERS, 'there are four players');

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
    ), (share) => (
        mix(0.36, 1, smooth(0, WIDE_FROM, mix(from, to, share)))
    ));
}

export function paint_notes(ink: Ink, road: Road, flight: Flight, player: number): void {
    assert(ink !== null, 'there is no ink');
    assert(road.long > 0, 'the road goes nowhere');
    assert(flight.to >= flight.from, 'a sound flies forwards');
    assert(player < PLAYERS, 'there are four players');

    const first = Math.max(0, Math.ceil((flight.to - NOTE_FIRST - road.long + 1) / NOTE_APART));
    const count = Math.floor((flight.to - NOTE_FIRST - flight.from) / NOTE_APART) + 1;
    let ahead: Vector | null = null;

    for (let index = first; index < count; index += 1) {
        const far = flight.to - NOTE_FIRST - index * NOTE_APART;
        const top = paint_note(ink, road, far, index + player * 5);

        if (ahead !== null) paint_beam(ink, ahead, top);

        ahead = (index + player) % BEAM_EVERY === 0 ? top : null;
    }
}

function paint_beam(ink: Ink, from: Vector, to: Vector): void {
    assert(ink !== null, 'there is no ink');
    assert(from.length === 3, 'a beam starts at a stem');
    assert(to.length === 3, 'a beam ends at a stem');

    ink.lay({
        facing: FACING,
        group: 0,
        seed: 0.4,
        tone: TONE_INK,
        width: 0.22,
    }, (share) => mix_vector(from, to, share));
}

function paint_note(ink: Ink, road: Road, far: number, name: number): Vector {
    assert(ink !== null, 'there is no ink');
    assert(road.long > 0, 'the road goes nowhere');
    assert(Number.isFinite(far), 'a note lies somewhere on the road');
    assert(name >= 0, 'the notes are counted from zero');

    const place = walk(road, far);
    const way = normalize(subtract(walk(road, far + 0.3), walk(road, far - 0.3)));
    const up = normalize(cross(way, FACING));
    const noise = read_noise(name * 3.1);
    const head = add(place, add(scale(up, mix(-0.42, -0.10, noise)), [0, 0, 0.09]));
    const foot = add(head, scale(way, -0.24));
    const top = add(foot, scale(up, 0.86));
    const seed = noise * 0.9;

    ink.lay({
        facing: FACING,
        group: 0,
        seed,
        tone: TONE_INK,
        width: 0.44,
    }, (share) => add(head, add(
        scale(way, mix(-0.31, 0.31, share)),
        scale(up, mix(0.09, -0.09, share)),
    )), (share) => (
        Math.sqrt(1.04 - (share * 2 - 1) ** 2)
    ));

    ink.lay({
        facing: FACING,
        group: 0,
        seed,
        tone: TONE_INK,
        width: 0.12,
    }, (share) => mix_vector(foot, top, share));

    return top;
}

export function read_lane({ out, place }: Bell, spot: Vector, player: number, time: number): Road {
    assert(out.length === 3, 'a horn points somewhere');
    assert(place.length === 3, 'a horn is somewhere');
    assert(spot.length === 3, 'a player stands somewhere');
    assert(player < PLAYERS, 'there are four players');
    assert(Number.isFinite(time), 'the time is not a number');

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
    assert(is_vector(from, lift, bend, to), 'a curve needs four places');
    assert(share >= 0, 'a curve starts at its start');
    assert(share <= 1, 'a curve ends at its end');

    const rest = 1 - share;
    const near = add(scale(from, rest ** 3), scale(lift, 3 * rest ** 2 * share));

    return add(near, add(scale(bend, 3 * rest * share ** 2), scale(to, share ** 3)));
}

function read_wave(across: number, time: number): number {
    assert(Number.isFinite(across), 'a wave is read somewhere');
    assert(Number.isFinite(time), 'the time is not a number');

    const high = 0.5 * Math.sin(across * 0.2 + time * 2.3);
    assert(Math.abs(high) <= 0.5, 'the wave is too high');

    return high;
}
