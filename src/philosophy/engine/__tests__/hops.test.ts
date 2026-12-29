import { describe, expect, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { BALL_SIZE, MEASURES, STONE_STRIDE } from '../measures';
import { count_from, create_row } from '../path';
import { add, at, distance, scale, subtract, VECTOR_ZERO, type Vector } from '../vector';
import { World } from '../world';
import type { Mover } from '../mover';

const FRAME = 1 / 240;
const FRAME_TINY = 1 / 4000;
const STONES = 10;
const TOUCH_SECONDS = 0.1;

interface Crossing {
    readonly mover: Mover;
    readonly world: World;
}

function create_crossing(stride: number, total: number): Crossing {
    assert(stride > 0, 'the distance between the stones is not positive');
    assert(total > 1, 'the number of stones is less than 2');

    const world = new World();
    world.stones.arrange(count_from(0, total - 1).map((index) => ({ x: stride * index, z: 0 })));
    world.stones.finish();

    const mover = world.spare();
    mover.rest_on(world.stones.ground(0), BALL_SIZE);

    return { mover, world };
}

function find_landings(stride: number, total: number): readonly number[] {
    assert(stride > 0, 'the distance between the stones is not positive');
    assert(total > 0, 'the number of landings is not positive');

    const { mover, world } = create_crossing(stride, 2);
    const path = count_from(0, total).map((hop) => hop % 2);
    const landings: number[] = [];
    mover.follow(world.hops(mover, path));

    for (let guard = 0; guard < 60 / FRAME; guard += 1) {
        const before = mover.ground;
        world.advance(FRAME);

        if (mover.ground !== null) {
            const [x, z] = mover.offset;

            if (mover.ground !== before) landings.push(Math.hypot(x.value, z.value));
        }

        if (!mover.busy) break;
    }

    assert(landings.length === total, 'the number of landings is incorrect');

    return landings;
}

function find_pace(spots: readonly Vector[], index: number): Vector {
    assert(index > 0, 'the position index is not positive');
    assert(index < spots.length, 'the position index is out of range');

    return scale(subtract(at(spots, index), at(spots, index - 1)), 1 / FRAME_TINY);
}

describe('a ball that hops across the stones', () => {
    test('the forward speed does not fall below 0.4 times the mean', () => {
        const { mover, world } = create_crossing(STONE_STRIDE, STONES);
        const last = world.stones.ground(STONES - 1);
        const paces: number[] = [];
        let longest = 0;
        let touched = 0;
        mover.follow(world.hops(mover, count_from(0, STONES - 1)));

        for (let guard = 0; guard < 30 / FRAME; guard += 1) {
            const { spot } = mover;
            world.advance(FRAME);

            if (mover.ground === last) break;
            if (mover.ground === world.stones.ground(0)) continue;

            touched = mover.ground === null ? 0 : touched + FRAME;
            longest = Math.max(longest, touched);
            paces.push((mover.spot[0] - spot[0]) / FRAME);
        }

        const mean = paces.reduce((sum, pace) => sum + pace, 0) / paces.length;

        expect(mover.ground).toBe(last);
        expect(Math.min(...paces)).toBeGreaterThan(0.4 * mean);
        expect(longest).toBeLessThan(TOUCH_SECONDS);
    });

    test.each([1, 2, 4, 8])('lands near the middle after a jump of %d stones', (strides) => {
        const landings = find_landings(strides * STONE_STRIDE, 24);
        const farthest = Math.max(...landings) / MEASURES.stone_half;
        const nearest = Math.min(...landings) / MEASURES.stone_half;

        expect(farthest).toBeLessThan(strides > 1 ? 0.36 : 0.45);
        expect(farthest - nearest).toBeGreaterThan(0.05);
    });

    test('the impulse on a stone equals the change in velocity of the ball', () => {
        const { mover, world } = create_crossing(STONE_STRIDE, 3);
        const strike = spyOn(world.stones, 'strike');
        const middle = world.stones.ground(1);
        const spots: Vector[] = [mover.spot];
        let [arrives, leaves] = [0, 0];
        mover.follow(world.hops(mover, [0, 1, 2]));

        for (let guard = 0; guard < 4 / FRAME_TINY; guard += 1) {
            const before = mover.ground;
            world.advance(FRAME_TINY);
            spots.push(mover.spot);

            if (mover.ground === before) continue;
            if (mover.ground === middle) arrives = spots.length - 1;
            if (before === middle) leaves = spots.length - 1;
            if (leaves > 0) break;
        }

        for (let step = 0; step < 4; step += 1) {
            world.advance(FRAME_TINY);
            spots.push(mover.spot);
        }

        const lost = subtract(find_pace(spots, arrives - 1), find_pace(spots, leaves + 2));

        const pushed = strike.mock.calls
            .filter(([index]) => index === 1)
            .reduce((sum, [, , hit]) => add(sum, hit), VECTOR_ZERO);

        expect(arrives).toBeGreaterThan(0);
        expect(lost[1]).toBeLessThan(-5);
        expect(distance(pushed, lost)).toBeLessThan(0.1);
    });
});

describe('World.hops', () => {
    test('returns the same targets with and without a splash of another ball', () => {
        const paths = [false, true].map((splashes) => {
            const world = new World();
            world.stones.arrange(create_row(0, 0, STONES));
            world.stones.finish();

            const [mover, other] = [at(world.balls, 0), at(world.balls, 1)];
            mover.rest_on(world.stones.ground(0), BALL_SIZE);

            if (splashes) world.dunk(other, 5, 6);

            const drops = world.drops.count;
            const targets = world.hops(mover, count_from(0, STONES - 1)).map((leg) => leg.target);

            return { drops, targets };
        });

        expect(at(paths, 0).drops).toBe(0);
        expect(at(paths, 1).drops).toBeGreaterThan(0);
        expect(at(paths, 1).targets).toEqual(at(paths, 0).targets);
    });
});
