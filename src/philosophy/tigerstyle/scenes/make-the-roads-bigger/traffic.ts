import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { add, scale, type Vector } from '@/philosophy/engine/vector';
import { read_noise } from '../../engine/noise';
import { LANES, read_lane, read_spot } from './street';
import type { Ink } from '../../engine/ink';

export const CARS = 9;
export const CYCLE = 4.4;
export const TRAILS_MOST = 90;

const APART = 60;
const BUS_AWAY = 320;
const BUS_FIRST = -618;
const BUS_KEEN = 8.2;
const BUS_PACE = 230;
const BUS_PULL = 68;
const BUS_STOP = -58;
const FIRST = -10;
const HIDDEN = 2;
const NEAREST = 100;
const FARTHEST = -640;
const LANES_IN = 3;
const LIT = Object.freeze([6.2, 8.4] as const);
const PER_LANE = 5;
const FACING: Vector = Object.freeze([0.1, 0.55, 0.83] as const);
const PACE = 230;
const PULL = 150;
const TONE_CORAL = 2;
const TONE_CREAM = 0;
const TONE_SODIUM = 1;
const TRACK = NEAREST - FARTHEST;

export interface Ride {
    readonly along: number;
    readonly pace: number;
}

export const RIDE_NONE: Ride = Object.freeze({ along: BUS_FIRST, pace: 0 });

export function advance_bus(ride: Ride, wanted: boolean, spent: number): Ride {
    assert(ride.along >= BUS_FIRST, 'the bus is behind its first position');
    assert(typeof wanted === 'boolean', 'the wanted flag is not a boolean');
    assert(spent >= 0, 'the elapsed time is negative');

    const { along, pace } = ride;
    const waits = wanted && along <= BUS_STOP;
    let next = RIDE_NONE;

    if (waits) {
        const left = BUS_STOP - along;
        const quick = BUS_KEEN * left ** 0.565 + 0.6;
        next = { along: Math.min(BUS_STOP, along + quick * spent), pace: 0 };
    } else if (along > BUS_FIRST) {
        const quick = Math.min(BUS_PACE, pace + BUS_PULL * spent);
        next = { along: along + quick * spent, pace: quick };
    } else {
        next = RIDE_NONE;
    }

    return next.along < BUS_AWAY ? next : RIDE_NONE;
}

export function read_away(since: number, slot: number): number {
    assert(since >= 0, 'the elapsed time is negative');
    assert(slot < CARS, 'the queue slot is out of range');

    const time = Math.max(0, since - Math.max(0, slot - HIDDEN) * 0.13);
    const speeding = Math.min(time, PACE / PULL);
    const away = PULL * speeding ** 2 / 2 + PACE * (time - speeding);
    assert(away >= 0, 'the driven distance is negative');

    return away;
}

export function read_slot(clock: number, car: number): number {
    assert(clock >= 0, 'the clock is negative');
    assert(car < CARS, 'the car index is out of range');

    const slot = ((car - Math.floor(clock / CYCLE)) % CARS + CARS) % CARS;
    assert(slot < CARS, 'the queue slot is out of range');

    return slot;
}

export function read_queue(clock: number, slot: number): number {
    assert(clock >= 0, 'the clock is negative');
    assert(slot < CARS, 'the queue slot is out of range');

    const late = slot * 0.34;
    const time = clock - Math.floor(clock / CYCLE) * CYCLE;
    const moved = smooth(late, late + 1.7, time);
    const along = FIRST - (slot - HIDDEN - moved) * APART;
    assert(Number.isFinite(along), 'the position of the car is not finite');

    return along;
}

export function paint_trails(ink: Ink, lane: number, since: number, light: number): void {
    assert(ink !== null, 'the ink is null');
    assert(lane < LANES, 'the lane index is out of range');
    assert(since >= 0, 'the elapsed time is negative');
    assert(light >= 0, 'the light level is negative');

    if (light < 0.02) return;

    const inwards = lane < LANES_IN;
    const pace = 175 + read_noise(lane * 7.3) * 70;
    const apart = 178 + read_noise(lane * 3.7 + 2) * 40;

    for (let index = 0; index < PER_LANE; index += 1) {
        const name = lane * PER_LANE + index;
        const flown = since * pace - index * apart - read_noise(name) * 60;

        if (flown < 0) continue;

        const round = Math.floor(flown / (PER_LANE * apart));
        const head = flown - round * PER_LANE * apart;
        const long = 70 + read_noise(name * 5.1 + round) * 90;
        const from = Math.min(head, TRACK);
        const to = Math.max(0, head - long);

        if (from - to < 4) continue;

        const across = read_lane(lane) + (read_noise(name * 2.3) - 0.5) * 5;

        for (const [beam, high] of LIT.entries()) {
            const wide = beam === 0 ? 2.7 : 1.0;
            const plain = inwards ? TONE_CREAM : TONE_CORAL;
            const tone = (beam + index) % 2 === 0 ? plain : TONE_SODIUM;

            ink.lay({
                facing: FACING,
                group: lane,
                seed: read_noise(name + beam * 0.37) * 0.9,
                tone: inwards || beam > 0 ? tone : TONE_CORAL,
                width: wide,
            }, (share) => {
                const far = mix(from, to, share);
                const along = inwards ? FARTHEST + far : NEAREST - far;
                const wobble = Math.sin(far * 0.05 + name) * 0.5;

                return add(read_spot(along, across + beam * 1.4), scale([0, 1, 0], high + wobble));
            });
        }
    }
}
