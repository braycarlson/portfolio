import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import {
    advance_bus,
    CARS,
    read_away,
    read_queue,
    read_slot,
    RIDE_NONE,
    type Ride,
} from '../scenes/make-the-roads-bigger/traffic';
import { find_worst, FRAME, list_frames } from './chance';
import { create_library } from './fakes';
import { load_skin } from './skin';
import address from '../scenes/make-the-roads-bigger/car.bin?url';
import layout from '../scenes/make-the-roads-bigger/car.json';

const BEHIND_THE_VIEWER = 100;
const FRAMES = list_frames(45);
const STOP = -58;

afterAll(() => { mock.restore(); });

function list_along(clock: number): readonly number[] {
    assert(clock >= 0, 'the clock is negative');

    return Array.from({ length: CARS }, (_, car) => read_queue(clock, read_slot(clock, car)));
}

async function measure_car(): Promise<number> {
    create_library();
    const { places } = await load_skin(layout, address);
    const sizes = [0, 1, 2].map((axis) => {
        const spots = Array.from(places).filter((_, index) => index % 3 === axis);

        return spots.reduce((most, spot) => Math.max(most, spot), -Infinity)
            - spots.reduce((least, spot) => Math.min(least, spot), Infinity);
    });
    const long = Math.max(...sizes);
    assert(long > 30, 'the car is not longer than 30 units');

    return long;
}

function ride(seconds: number, wanted: boolean, from: Ride, frame = FRAME): readonly Ride[] {
    assert(seconds > 0, 'the number of seconds is not positive');
    assert(from.pace >= 0, 'the speed of the bus is negative');
    assert(frame > 0, 'the frame time is not positive');

    const rides = [from];

    for (let index = 0; index < seconds / frame; index += 1) {
        rides.push(advance_bus(at(rides, index), wanted, frame));
    }

    return rides;
}

describe('the queue of cars', () => {
    test('assigns a different slot to each car', () => {
        for (const clock of FRAMES) {
            const slots = Array.from({ length: CARS }, (_, car) => read_slot(clock, car));

            expect(new Set(slots).size).toBe(CARS);
        }
    });

    test('the cars do not touch each other', async () => {
        const long = await measure_car();
        const least = -find_worst(FRAMES.length, (index) => {
            const line = [...list_along(at(FRAMES, index))].sort((one, other) => one - other);

            return -Math.min(...line.slice(1).map((along, slot) => along - at(line, slot)));
        });

        expect(least).toBeGreaterThan(long + 5);
    });

    test('a car only moves forward until it is behind the viewer', () => {
        for (let index = 1; index < FRAMES.length; index += 1) {
            const [before, now] = [at(FRAMES, index - 1), at(FRAMES, index)].map(list_along);

            for (const [car, along] of (now ?? []).entries()) {
                const last = at(before ?? [], car);

                if (along < last) {
                    expect(last).toBeGreaterThan(BEHIND_THE_VIEWER);
                } else {
                    expect(along - last).toBeLessThan(1.2);
                }
            }
        }
    });

    test('no car travels farther than the car in front of it', () => {
        for (const since of list_frames(8)) {
            const away = Array.from({ length: CARS }, (_, slot) => read_away(since, slot));

            for (let slot = 1; slot < CARS; slot += 1) {
                expect(at(away, slot)).toBeLessThanOrEqual(at(away, slot - 1));
            }
        }

        const aways = list_frames(8).map((since) => read_away(since, 0));
        const sorted = [...aways].sort((one, other) => one - other);

        expect(at(aways, 1)).toBeLessThan(0.05);
        expect(aways).toEqual(sorted);
    });
});

describe('the bus', () => {
    test('drives to the stop and remains there', () => {
        const rides = ride(30, true, RIDE_NONE);

        for (let index = 1; index < rides.length; index += 1) {
            expect(at(rides, index).along).toBeGreaterThanOrEqual(at(rides, index - 1).along);
            expect(at(rides, index).along).toBeLessThanOrEqual(STOP);
        }

        expect(at(rides, rides.length - 1).along).toBe(STOP);
    });

    test('accelerates away from the stop and returns to RIDE_NONE', () => {
        const rides = ride(12, false, { along: STOP, pace: 0 });
        const gone = rides.findIndex(({ along }) => along === RIDE_NONE.along);

        expect(gone).toBeGreaterThan(60);

        for (let index = 1; index < gone; index += 1) {
            expect(at(rides, index).pace).toBeGreaterThanOrEqual(at(rides, index - 1).pace);
            expect(at(rides, index).along).toBeGreaterThan(at(rides, index - 1).along);
        }

        expect(at(rides, rides.length - 1)).toEqual(RIDE_NONE);
    });

    test('has nearly the same position at a quarter of the frame rate', () => {
        const [quick, slow] = [ride(6, true, RIDE_NONE), ride(6, true, RIDE_NONE, FRAME * 4)];
        const apart = at(quick, quick.length - 1).along - at(slow, slow.length - 1).along;

        expect(Math.abs(apart)).toBeLessThan(6);
    });
});
