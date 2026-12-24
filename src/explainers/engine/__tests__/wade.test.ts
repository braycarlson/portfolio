import { describe, expect, spyOn, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { BALL_SIZE } from '../measures';
import { count_from, create_row } from '../path';
import { at, VECTOR_UP, type Pair, type Vector } from '../vector';
import { World } from '../world';
import type { Ground } from '../ground';

const FRAME = 1 / 60;
const STONES = 6;

class Lift implements Ground {
    public depth = 0;
    public readonly drag = 0.24;
    public readonly rate = 5.2;
    public readonly reach = 0.2;
    public readonly rebound = 0;
    public readonly up = VECTOR_UP;

    public carry(): void {}

    public place([x, z]: Pair, size: number): Vector {
        assert(Number.isFinite(x + z), 'what stands on a raft stands somewhere');
        assert(size > 0, 'what stands on a raft can be seen');

        return [x, size - this.depth, z];
    }

    public strike(): void {}
}

function create_water(): World {
    const world = new World();
    world.stones.arrange(create_row(0, 0, STONES));
    world.stones.finish();

    return world;
}

function run(world: World, seconds: number, each: () => void): void {
    assert(world.movers.length > 0, 'nobody is there to watch');
    assert(seconds > 0, 'watching takes time');

    for (let clock = 0; clock < seconds; clock += FRAME) {
        world.advance(FRAME);
        each();
    }
}

describe('water', () => {
    test('stays closed under a ball that hops over the stones', () => {
        const world = create_water();
        const wake = spyOn(world.pond, 'wake');
        const mover = world.spare();
        mover.follow([
            ...world.enter(mover, 0),
            ...world.hops(mover, count_from(0, STONES - 1)),
        ]);
        run(world, 6, () => {});

        expect(mover.ground).toBe(world.stones.ground(STONES - 1));
        expect(wake).not.toHaveBeenCalled();
        expect(world.drops.count).toBe(0);
    });

    test('opens for a ball that jumps in, and closes over it', () => {
        const world = create_water();
        const wake = spyOn(world.pond, 'wake');
        const mover = world.spare();
        const holes: number[] = [];
        const heights: number[] = [];
        let drops = 0;
        mover.rest_on(world.stones.ground(2), BALL_SIZE);
        mover.follow(world.leave(mover));

        run(world, 4, () => {
            const [first] = world.pond.wakes;

            if (mover.size > 0) heights.push(mover.spot[1]);
            if (first) holes.push(first.hole);

            drops = Math.max(drops, world.drops.count);
        });

        expect(wake).toHaveBeenCalledTimes(1);
        expect(Math.min(...heights)).toBeLessThan(-BALL_SIZE);
        expect(Math.max(...holes)).toBeGreaterThan(0.9 * BALL_SIZE);
        expect(at(holes, holes.length - 1)).toBe(0);
        expect(drops).toBeGreaterThan(8);
        expect(mover.size).toBe(0);
    });

    test('opens for a ball that jumps out, and closes behind it', () => {
        const world = create_water();
        const wake = spyOn(world.pond, 'wake');
        const mover = world.spare();
        const holes: number[] = [];
        mover.follow(world.surface(mover, 3));

        run(world, 4, () => {
            const [first] = world.pond.wakes;

            if (first) holes.push(first.hole);
        });

        expect(wake).toHaveBeenCalledTimes(1);
        expect(Math.max(...holes)).toBeGreaterThan(0.5 * BALL_SIZE);
        expect(at(holes, holes.length - 1)).toBe(0);
        expect(mover.ground).toBe(world.stones.ground(3));
    });

    test('is not moved by a ball that is only put into it', () => {
        const world = create_water();
        const wake = spyOn(world.pond, 'wake');
        const mover = world.spare();
        mover.rest([4, 0.1, 6], BALL_SIZE);
        run(world, 1, () => {});

        expect(wake).not.toHaveBeenCalled();
    });

    test('stays closed around a ball on a low raft until the raft goes under', () => {
        const world = create_water();
        const wake = spyOn(world.pond, 'wake');
        const mover = world.spare();
        const raft = new Lift();
        mover.rest_on(raft, BALL_SIZE);
        raft.depth = 0.6;
        run(world, 1, () => {});

        expect(wake).not.toHaveBeenCalled();

        run(world, 1, () => {
            raft.depth += 2 * FRAME;
        });

        expect(mover.spot[1]).toBeLessThan(-BALL_SIZE);
        expect(wake).toHaveBeenCalledTimes(1);
        expect(at(world.pond.wakes, 0).hole).toBe(0);
    });
});
