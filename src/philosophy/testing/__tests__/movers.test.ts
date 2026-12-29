import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { spin, swing, turn, type Gear, type Hand } from '../cast/clockwork';
import { DECK, raise } from '../cast/drawbridge';
import { LEANS } from '../cast/lanterns';
import { follow, tread } from '../cast/prints';
import { rise } from '../cast/smoke';
import { blow, find_lean, rain } from '../cast/weather';
import { play } from '../engine/actors';
import type { Sprite } from '../engine/moment';
import { perform, write_script, type Script } from '../engine/script';
import { find_film, SHEETS } from '../engine/sheets';
import { is_drawn, read_pages } from './pages';

const CLOUDS = 9;
const DEGREES = 180 / Math.PI;
const FRAME = 1 / 60;
const GUSTS = Object.freeze([1.1, 2.6, 4.2, 6.0, 7.7, 9.2]);
const PAGES = await read_pages(['bridge', 'clock', 'ellie', 'mamas']);
const PLACE: Vector = Object.freeze([40, 260, -120] as const);
const PLANKS = 10;
const SOLE = 5;
const STEP = 360 / 48;
const TIP = 0.85;

const ROUTES: readonly (readonly Pair[])[] = Object.freeze([
    [[-200, 0], [260, 0]],
    [[-120, 30], [10, -44], [190, 12]],
]);

const WALKERS: readonly Script[] = Object.freeze((['ellie', 'mamas'] as const).flatMap((sheet) => (
    ['trot', 'walk'].map((film) => write_script(sheet, [-400, 20], [
        { film, to: [420, -20] },
        { film: 'stand', seconds: 9 },
    ]))
)));

function count_deck(sides: readonly Sprite[], x: number): number {
    assert(sides.length > 0, 'the list of bridge sprites is empty');
    assert(Number.isFinite(x), 'the x coordinate is not finite');

    const rows = sides.flatMap((side): number[] => {
        const { cell: [, , , tall], left, top } = at(SHEETS[side.sheet].frames, side.frame);
        const across = side.flip ? side.place[0] - x : x - side.place[0];
        const column = Math.floor(across - left);
        const all = Array.from({ length: tall }, (_, row) => row);

        return all.filter((row) => is_drawn(PAGES, side.sheet, side.frame, [column, row]))
            .map((row) => side.place[1] + top - row);
    });

    assert(rows.every(Number.isFinite), 'the height of a pixel is not finite');

    return new Set(rows).size;
}

function find_direction(hand: Sprite): number {
    assert(hand.frame >= 0, 'the frame index is negative');
    assert(hand.sheet === 'clock', 'the sprite is not on the clock sheet');

    const { flip = false, frame, sheet } = hand;
    const { cell: [, , wide, tall], left, top } = at(SHEETS[sheet].frames, frame);

    const spots = Array.from({ length: wide * tall }, (_, index): Pair => (
        [index % wide, Math.floor(index / wide)]
    )).filter((spot) => is_drawn(PAGES, sheet, frame, spot)).map(([column, row]): Pair => (
        [left + column + 0.5, top - row - 0.5]
    ));

    const far = Math.max(...spots.map((spot) => Math.hypot(...spot)));
    const tip = spots.filter((spot) => Math.hypot(...spot) > far * TIP);
    const x = tip.reduce((sum, spot) => sum + spot[0], 0) * (flip ? -1 : 1);
    const y = tip.reduce((sum, spot) => sum + spot[1], 0);
    const angle = (Math.atan2(x, y) * DEGREES + 360) % 360;
    assert(Number.isFinite(angle), 'the angle of the hand is not finite');

    return angle;
}

function find_off(one: number, other: number): number {
    assert(Number.isFinite(one), 'the first angle is not finite');
    assert(Number.isFinite(other), 'the second angle is not finite');

    const far = Math.abs(one - other) % 360;
    const off = Math.min(far, 360 - far);
    assert(off <= 180, 'the difference is greater than 180 degrees');

    return off;
}

function watch_smoke(clock: number): readonly Sprite[] {
    assert(Number.isFinite(clock), 'the time is not finite');
    assert(PLACE[1] > 0, 'the height of the chimney is not positive');

    return rise(PLACE, clock).sprites ?? [];
}

function is_trodden(script: Script, clock: number, x: number): boolean {
    assert(script.beats.length > 0, 'the script has no beats');
    assert(clock >= 0, 'the step time is negative');
    assert(Number.isFinite(x), 'the x coordinate of the paw print is not finite');

    const { sprite } = play(perform(script, clock));
    const { left, top } = at(SHEETS[sprite.sheet].frames, sprite.frame);
    const column = Math.round(x - sprite.place[0] - left);

    const columns = Array.from({ length: SOLE * 2 + 1 }, (_, index) => column + index - SOLE);

    return columns.some((near) => (
        [1, 2, 3].some((row) => is_drawn(PAGES, sprite.sheet, sprite.frame, [near, top - row]))
    ));
}

describe('rise', () => {
    test('clouds start at the chimney and move only upwards', () => {
        expect(watch_smoke(-0.1)).toEqual([]);

        const born = new Set<number>();

        for (let clock = FRAME; clock < 20; clock += FRAME) {
            const [before, now] = [watch_smoke(clock - FRAME), watch_smoke(clock)];
            born.add(now.length);

            for (const [index, { place: [, high] }] of now.entries()) {
                expect(high).toBeGreaterThanOrEqual(PLACE[1]);

                const old = before[index]?.place[1] ?? PLACE[1];
                const climbs = high - old;

                if (climbs < 0) expect(high - PLACE[1]).toBeLessThan(2);
                if (climbs > 0) expect(climbs).toBeLessThan(2);
            }
        }

        expect(Math.max(...born)).toBe(CLOUDS);
    });
});

describe('the clock', () => {
    test('the hands point in the direction of the given angle', () => {
        const wrong: unknown[] = [];

        for (const hand of ['hour', 'minute'] as const satisfies readonly Hand[]) {
            for (let angle = 0; angle < 720; angle += 2.5) {
                const seen = find_direction(turn(hand, PLACE, angle));
                const off = find_off(seen, angle % 360);

                if (off > STEP) wrong.push({ angle, hand, off });
            }
        }

        expect(wrong).toEqual([]);
    });

    test('the pendulum is vertical at an angle of 0 and swings symmetrically', () => {
        for (const rod of ['rod', 'short'] as const) {
            const hangs = find_direction(swing(PLACE, 0, rod));
            expect(find_off(hangs, 180)).toBeLessThan(1.5);

            for (let angle = 2; angle <= 12; angle += 2) {
                const [left, right] = [-angle, angle].map((lean) => (
                    find_direction(swing(PLACE, lean, rod)) - 180
                )) as [number, number];

                expect(Math.abs(left + right)).toBeLessThan(1.5);
                expect(Math.abs(right - angle)).toBeLessThan(1.5);
            }
        }
    });

    test('the gears show 18 frames and repeat after 90 degrees', () => {
        for (const gear of ['big', 'middle', 'small'] as const satisfies readonly Gear[]) {
            const frames = Array.from({ length: 90 }, (_, angle) => (
                spin(gear, PLACE, angle + 0.5).frame
            ));

            expect(new Set(frames).size).toBe(18);
            expect(spin(gear, PLACE, 90.5).frame).toBe(at(frames, 0));
            expect(spin(gear, PLACE, -89.5).frame).toBe(at(frames, 0));
        }
    });
});

describe('raise', () => {
    test('the deck has no gap when both halves are down', () => {
        const sides = [...raise('left', 0), ...raise('right', 0)].filter(({ sheet }) => (
            sheet === 'bridge'
        ));

        const open: number[] = [];

        for (let x = DECK[0] + 0.5; x < DECK[1]; x += 1) {
            if (count_deck(sides, x) < PLANKS) open.push(x);
        }

        expect(open).toEqual([]);
        expect(count_deck([...raise('left', 0)].slice(1), 60)).toBe(0);
    });

    test('a half is lower by the given offset', () => {
        const [even, low] = [raise('right', 0), raise('right', 0, 15)];

        for (const [index, { place }] of low.entries()) {
            expect(at(even, index).place[1] - place[1]).toBe(15);
        }
    });
});

describe('paw prints', () => {
    test('are between the ends of the route, half on the near and half on the far side', () => {
        for (const route of ROUTES) {
            const prints = tread(route);
            const [first, last] = [at(route, 0), at(route, route.length - 1)];
            expect(prints.length).toBeGreaterThan(10);

            for (const { lies, place: [x] } of prints) {
                expect(lies).toBe(true);
                expect(x).toBeGreaterThanOrEqual(first[0]);
                expect(x).toBeLessThanOrEqual(last[0]);
            }

            const sides = Map.groupBy(prints, ({ frame }) => frame);
            const [near, far] = [...sides.values()].map(({ length }) => length);
            assert(near !== undefined, 'the prints of the near paws are missing');
            assert(far !== undefined, 'the prints of the far paws are missing');
            expect(Math.abs(near - far)).toBeLessThanOrEqual(2);
        }
    });

    test('follow returns 4 prints per stride', () => {
        for (const script of WALKERS) {
            const { film } = at(script.beats, 0);
            const { stride } = find_film(script.sheet, film);
            const prints = follow(script, at(script.starts, 1));

            expect(Math.abs(prints.length - 820 / stride * 4)).toBeLessThanOrEqual(4);
        }
    });

    test('appear one at a time, each under a paw on the ground', () => {
        for (const script of WALKERS) {
            let count = 0;

            for (let clock = 0; clock < at(script.starts, 1); clock += FRAME) {
                const prints = follow(script, clock);
                expect(prints.length).toBeGreaterThanOrEqual(count);
                expect(prints.length).toBeLessThanOrEqual(count + 1);

                if (prints.length > count) {
                    expect(is_trodden(script, clock, at(prints, count).place[0])).toBe(true);
                }

                count = prints.length;
            }

            expect(count).toBeGreaterThan(10);
            expect(follow(script, at(script.starts, 1) + 9)).toHaveLength(count);
        }
    });
});

describe('the storm', () => {
    test('each leaf moves to the left above the ground', () => {
        const count = blow(0).sprites?.length ?? 0;
        expect(count).toBeGreaterThan(10);

        for (let clock = FRAME; clock < 12; clock += FRAME) {
            const [before, now] = [blow(clock - FRAME).sprites ?? [], blow(clock).sprites ?? []];
            expect(now.length).toBe(count);

            for (const [index, { place: [x, y] }] of now.entries()) {
                const old = at(before, index).place;
                expect(y).toBeGreaterThan(0);

                if (x > old[0]) expect(x - old[0]).toBeGreaterThan(1400);
                else expect(old[0] - x).toBeLessThan(14);
            }
        }
    });

    test('find_lean returns an integer from 0 to 6 and rain scales with its share', () => {
        for (let clock = 0; clock < 14; clock += FRAME) {
            for (const x of [-300, 0, 300]) {
                const lean = find_lean(clock, x, GUSTS);
                expect(Number.isInteger(lean)).toBe(true);
                expect(lean).toBeGreaterThanOrEqual(0);
                expect(lean).toBeLessThanOrEqual(LEANS);
            }
        }

        const [full, some] = [rain(1), rain(0.25)].map(({ motes = [] }) => at(motes, 0).tint[3]);
        expect(rain(0)).toEqual({});
        expect(some).toBeCloseTo((full ?? 0) / 4, 9);
    });
});
