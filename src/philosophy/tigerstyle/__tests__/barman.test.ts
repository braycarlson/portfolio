import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    at,
    distance,
    is_vector,
    subtract,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { INK_FIELDS, type Ink } from '../engine/ink';
import { load_scene } from '../scenes';
import { find_rod_near, list_strains, read_bends, type Rod } from './arms';
import { FRAME } from './chance';
import { create_library } from './fakes';
import { read_joint } from './joints';
import { list_points, load_skin, read_point } from './skin';
import { play_run, read_cast, skip } from './stage';
import address from '../scenes/zero-technical-debt/cast.bin?url';
import layout from '../scenes/zero-technical-debt/cast.json';
import type { Cast } from '../engine/cast';
import type { Picture } from '../engine/scene';

const BAR = Object.freeze({ back: -1.5, front: 1.7, top: 10.4 } as const);
const CHALK_THICK = 0.056;
const DRAGS: Pair = Object.freeze([7, 7.4] as const);
const FILLS: Pair = Object.freeze([3.7, 4.7] as const);
const LIFTED = 0.15;
const LONG = 60_000;
const RESTS: Pair = Object.freeze([2.6, 4.6] as const);
const RETURNS: Pair = Object.freeze([0, 0.8] as const);
const SIDES = Object.freeze(['Left', 'Right'] as const);
const SKIN_EVERY = 5;
const SLACK = 25;
const WIPES: Pair = Object.freeze([5.6, 6.2] as const);

const VISITS = Object.freeze([
    { seconds: 12.9, step: 0 },
    { seconds: 8, step: 1 },
    { seconds: 17.5, step: 2 },
    { seconds: 2.9, step: 1 },
    { seconds: 5.4, step: 0 },
    { seconds: 7.2, step: 2 },
    { seconds: 1.4, step: 1 },
    { seconds: 7.3, step: 2 },
    { seconds: 0.2, step: 1 },
    { seconds: 1.5, step: 2 },
    { seconds: 3, step: 0 },
] as const);

interface Shown {
    readonly cast: Cast;
    readonly count: number;
    readonly picture: Picture;
    readonly since: number;
    readonly step: number;
}

const library = create_library();
const skin = await load_skin(layout, address);

const hand = list_points(skin, (bone) => (
    bone === 'b_RightHand' || bone.startsWith('b_RightFinger')
));

const fingers = Object.freeze([1, 2, 3].map((finger) => list_points(skin, (bone) => (
    bone === `b_RightFinger${finger}2` || bone === `b_RightFinger${finger}3`
))));

afterAll(() => {
    mock.restore();
});

async function attend(watch: (shown: Shown) => void): Promise<void> {
    assert(typeof watch === 'function', 'the watch callback is not a function');

    const scene = await load_scene('zero-technical-debt', library);
    let started = 0;

    for (const { seconds, step } of VISITS) {
        let count = 0;

        started = play_run(scene, { frame: FRAME, seconds, started, step }, (picture, since) => {
            watch({ cast: read_cast(picture, 0), count, picture, since, step });
            count += 1;
        });
    }
}

function find_bend([before, now, after]: readonly [Vector, Vector, Vector]): number {
    assert(is_vector(before, now, after), 'one of the 3 positions is not a valid vector');

    return distance(subtract(after, now), subtract(now, before));
}

function find_near(cast: Cast, points: readonly number[], place: Vector): number {
    assert(cast.poses.length > 0, 'the list of poses is empty');
    assert(points.length > 0, 'the list of skin points is empty');
    assert(is_vector(place), 'the position is not a valid vector');

    return Math.min(...points.map((point) => distance(read_point(cast, skin, point), place)));
}

function is_during(step: number, [from, to]: Pair, shown: Shown): boolean {
    assert(step >= 0, 'the step index is negative');
    assert(from < to, 'the start of the time range is not before its end');
    assert(shown.picture.clock >= 0, 'the step time is negative');

    const { clock } = shown.picture;

    return shown.step === step && clock >= from && clock < to;
}

function list_marks({ inks }: Picture): readonly Rod[] {
    assert(inks.length > 0, 'the picture has no inks');

    const { painted, size } = at(inks, 0) as Ink;
    const stride = size.points * INK_FIELDS;

    return Array.from({ length: painted.length / stride }, (_, stroke): Rod => {
        const [from, to] = [stroke * stride, (stroke + 1) * stride - INK_FIELDS];

        return [read_spot(painted, from), read_spot(painted, to)];
    });
}

function read_spot(painted: Float32Array, first: number): Vector {
    assert(painted.length > first, 'the index into the painted ink is out of range');
    assert(first >= 0, 'the index into the painted ink is negative');

    return [at(painted, first), at(painted, first + 1), at(painted, first + 2)];
}

describe('the bartender', () => {
    test('the thumb and two fingers touch the chalk in each sampled frame', async () => {
        const gaps: number[] = [];

        await attend(({ cast, count }) => {
            if (count % SKIN_EVERY > 0) return;

            const chalk = [cast.read_drawn('chalk'), cast.read_drawn('chalk_end')] as const;

            for (const points of fingers) {
                gaps.push(Math.min(...points.map((point) => (
                    find_rod_near(chalk, read_point(cast, skin, point))
                ))));
            }
        });

        expect(gaps.length).toBeGreaterThan(1500);
        expect(Math.min(...gaps)).toBeGreaterThan(CHALK_THICK - 0.01);
        expect(Math.max(...gaps)).toBeLessThan(CHALK_THICK + 0.05);
    }, LONG);

    test('new chalk marks end at the tip of the chalk', async () => {
        const gaps: number[] = [];
        let before: readonly Rod[] = [];

        await attend((shown) => {
            const marks = list_marks(shown.picture);
            const tip = shown.cast.read_drawn('chalk');
            const alone = is_during(1, FILLS, shown) || is_during(0, RETURNS, shown);

            const fresh = marks.map(([, end]) => end).filter((end) => (
                before.every((mark) => find_rod_near(mark, end) > 0.02)
            ));

            before = marks;

            if (!alone) gaps.push(...fresh.map((end) => distance(end, tip)));
        });

        expect(gaps.length).toBeGreaterThan(200);
        expect(Math.max(...gaps)).toBeLessThan(0.05);
    }, LONG);

    test('lifts the chalk off the board between two marks', async () => {
        const scene = await load_scene('zero-technical-debt', library);
        const heights: number[] = [0];
        const started = play_run(scene, { frame: FRAME, seconds: 5, started: 0, step: 0 }, skip);

        play_run(scene, { frame: FRAME, seconds: 3.8, started, step: 1 }, (picture, since) => {
            if (since < 0.6) return;

            heights.push(read_cast(picture, 0).read_drawn('chalk')[2] - layout.board.z);
        });

        const lifts = heights.slice(1).filter((high, index) => (
            high > LIFTED && at(heights, index) <= LIFTED
        ));

        expect(lifts).toHaveLength(9);
        expect(Math.min(...heights)).toBeGreaterThan(-0.05);
    }, LONG);

    test('the hand is at the start of the remaining mark while it wipes', async () => {
        const gaps: number[] = [];

        await attend((shown) => {
            if (!is_during(2, WIPES, shown)) return;

            for (const [start] of list_marks(shown.picture)) {
                gaps.push(find_near(shown.cast, hand, start));
            }
        });

        expect(gaps.length).toBeGreaterThan(20);
        expect(Math.max(...gaps)).toBeLessThan(0.3);
    }, LONG);

    test('the hands and the chalk move without abrupt changes of speed', async () => {
        const bends: number[] = [];
        let places: Vector[][] = [];

        await attend(({ cast, count }) => {
            if (count === 0) places = [];

            places.push([
                read_joint(cast, 'b_', 'RightHand'),
                read_joint(cast, 'b_', 'LeftHand'),
                cast.read_drawn('chalk'),
            ]);

            if (places.length < 3) return;

            const [before, now, after] = [at(places, 0), at(places, 1), at(places, 2)];
            bends.push(...now.map((place, index) => (
                find_bend([at(before, index), place, at(after, index)])
            )));
            places.shift();
        });

        expect(bends.length).toBeGreaterThan(10_000);
        expect(Math.max(...bends)).toBeLessThan(0.2);
    }, LONG);

    test('the angles of the arms and wrists are within their limits', async () => {
        const strains: string[] = [];

        await attend(({ cast }) => {
            for (const side of SIDES) {
                strains.push(...list_strains(read_bends(cast, 'b_', side), SLACK));
            }
        });

        expect(strains).toEqual([]);
    }, LONG);

    test('the right hand rests on the bar and does not pass through it', async () => {
        const lows: number[] = [];
        const rests: number[] = [];

        await attend((shown) => {
            if (shown.count % SKIN_EVERY > 0) return;

            const places = hand.map((point) => read_point(shown.cast, skin, point));
            const over = places.filter(([, , deep]) => deep > BAR.back && deep < BAR.front);
            const low = Math.min(...over.map(([, high]) => high));
            lows.push(low);

            if (is_during(2, RESTS, shown)) rests.push(low);
        });

        expect(Math.min(...lows)).toBeGreaterThan(BAR.top - 0.02);
        expect(Math.max(...rests)).toBeLessThan(BAR.top + 0.04);
    }, LONG);

    test('the hand covers the coin and the coin moves with the hand', async () => {
        const offs: Vector[] = [];

        await attend((shown) => {
            if (!is_during(2, DRAGS, shown)) return;

            const { cast } = shown;
            const coin = cast.read_drawn('coin');
            offs.push(subtract(coin, read_joint(cast, 'b_', 'RightHand')));

            expect(find_near(cast, hand, coin)).toBeLessThan(0.25);
        });

        expect(offs.length).toBeGreaterThan(30);
        expect(Math.max(...offs.map((off) => distance(off, at(offs, 0))))).toBeLessThan(0.05);
    }, LONG);

    test('the glow of the coin is off when the coin is below the bar top', async () => {
        let dropped = 0;

        await attend(({ cast, picture }) => {
            const [, high] = cast.read_drawn('coin');

            if (high > BAR.top - 0.3) return;

            dropped += 1;

            expect(Math.max(...at(picture.glows, 1).tint)).toBe(0);
        });

        expect(dropped).toBeGreaterThan(60);
    }, LONG);
});
