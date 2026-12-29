import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { BALL_SIZE, GRAVITY, MEASURES } from '../measures';
import { create_throw, Mover } from '../mover';
import { create_row } from '../path';
import { add, at, distance, subtract, type Vector } from '../vector';
import { World } from '../world';

const FRAME = 1 / 60;
const HIT: Vector = Object.freeze([0, -4, 0] as const);
const REST_SECONDS = 12;

function create_water(): World {
    const world = new World();
    world.stones.arrange(create_row(0, 0, 3));
    world.stones.finish();

    return world;
}

function find_apexes(heights: readonly number[]): readonly number[] {
    assert(heights.length > 2, 'the list has fewer than 3 heights');

    return heights.filter((height, index) => {
        const before = heights[index - 1] ?? Infinity;
        const after = heights[index + 1] ?? Infinity;

        return height > before && height >= after;
    });
}

function record(world: World, mover: Mover, seconds: number): readonly Vector[] {
    assert(world.movers.includes(mover), 'the world does not contain the mover');
    assert(seconds > 0, 'the number of seconds is not positive');

    return Array.from({ length: Math.round(seconds / FRAME) }, () => {
        world.advance(FRAME);

        return mover.spot;
    });
}

describe('a ball in the air', () => {
    test('the acceleration is constant and equal to gravity', () => {
        const mover = new Mover();
        const from = [0, 2, 0] as const;
        mover.place(from, BALL_SIZE);
        mover.follow([create_throw({ from, to: [6, 1, -3], top: 4 })]);

        const spots = Array.from({ length: 40 }, () => {
            mover.advance(FRAME);

            return mover.spot;
        });

        const pulls = spots.slice(2).map((spot, index) => {
            const [one, two] = [at(spots, index), at(spots, index + 1)];

            return subtract(subtract(spot, two), subtract(two, one));
        });

        const goal = [0, -GRAVITY * FRAME ** 2, 0] as const;

        expect(Math.max(...pulls.map((pull) => distance(pull, goal)))).toBeLessThan(1e-9);
    });
});

describe('a ball dropped on a stone', () => {
    test.each([0.4, 1, 2.5])('each bounce from %d is lower than the previous one', (height) => {
        const world = create_water();
        const mover = world.spare();
        const ground = world.stones.ground(1);
        const to = world.standing(1, BALL_SIZE);
        const from = add(to, [0, height, 0]);
        mover.place(from, BALL_SIZE);
        mover.follow([create_throw({ from, ground, to, top: from[1] })]);

        const heights = record(world, mover, 4).map((spot) => spot[1] - to[1]);
        const apexes = [height, ...find_apexes(heights).filter((apex) => apex > 0.02)];
        const gains = apexes.slice(1).filter((apex, index) => apex >= at(apexes, index));

        expect(apexes.length).toBeGreaterThan(1);
        expect(gains).toEqual([]);
        expect(mover.ground).toBe(ground);
        expect(Math.abs(at(heights, heights.length - 1))).toBeLessThan(0.1);
    });
});

describe('Stones.strike', () => {
    test('the stone sinks and returns to its position within 12 seconds', () => {
        const { stones } = create_water();
        const { center } = stones.slab(1);
        stones.strike(1, [0.3, -0.2], HIT);

        const seen = Array.from({ length: REST_SECONDS / FRAME }, () => {
            stones.advance(FRAME);

            return stones.slab(1);
        });

        const { center: rested, up } = at(seen, seen.length - 1);

        expect(Math.min(...seen.map((slab) => slab.center[1]))).toBeLessThan(center[1] - 0.02);
        expect(distance(rested, center)).toBeLessThan(0.02);
        expect(up[1]).toBeGreaterThan(0.9995);
    });

    test.each([
        [MEASURES.stone_half, 0],
        [-MEASURES.stone_half, 0],
        [0, MEASURES.stone_half],
        [0, -MEASURES.stone_half],
    ] as const)('a hit at %d, %d tilts the stone to that side', (x, z) => {
        const { stones } = create_water();
        stones.strike(1, [x, z], HIT);

        for (let clock = 0; clock < 0.1; clock += FRAME) stones.advance(FRAME);

        const { up } = stones.slab(1);

        expect(up[0] * x + up[2] * z).toBeGreaterThan(0.01);
    });
});
