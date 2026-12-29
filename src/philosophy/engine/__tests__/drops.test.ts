import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { DROP_FLOATS, DROP_TOTAL, Drops, type Wader } from '../drops';
import { BALL_SIZE, GRAVITY } from '../measures';
import { Pond } from '../pond';
import { at } from '../vector';

const FRAME = 1 / 60;
const UP: Wader = Object.freeze({
    size: BALL_SIZE,
    spot: [0, 1, 0],
    velocity: [2, 9, -1],
} as const);

interface Seen {
    readonly pace: readonly number[];
    readonly size: number;
    readonly spot: readonly number[];
}

function look(drops: Drops): readonly Seen[] {
    assert(drops.count <= DROP_TOTAL, 'the number of drops exceeds the capacity');

    const packed = drops.pack();

    return Array.from({ length: drops.count }, (_, index) => {
        const drop = [...packed.slice(index * DROP_FLOATS, (index + 1) * DROP_FLOATS)];

        return { pace: drop.slice(4, 7), size: at(drop, 3), spot: drop.slice(0, 3) };
    });
}

function splash(pace: number): number {
    assert(pace > 0, 'the speed of the ball is not positive');

    const drops = new Drops();
    const pond = new Pond();
    const wake = pond.wake([0, BALL_SIZE, 0]);
    let height = BALL_SIZE;
    let total = 0;

    for (let guard = 0; guard < 600; guard += 1) {
        if (height < -BALL_SIZE) break;

        const next = height - pace * FRAME;
        wake.follow([0, height, 0], [0, next, 0], BALL_SIZE);
        pond.advance(FRAME);

        const before = drops.count;
        const velocity = [0, -pace, 0] as const;
        drops.fling(wake, { size: BALL_SIZE, spot: [0, next, 0], velocity }, FRAME);
        total += drops.count - before;
        height = next;
    }

    assert(total >= 0, 'the number of drops is negative');

    return total;
}

describe('Drops', () => {
    test('a drop follows a parabola under gravity', () => {
        const drops = new Drops();
        const pond = new Pond();
        drops.trail(UP);

        const first = look(drops);

        for (let step = 0; step < 24; step += 1) drops.advance(FRAME, pond);

        const seconds = 24 * FRAME;
        const kept = look(drops);

        const goals = first.map(({ pace, spot }) => spot.map((from, axis) => {
            const pull = axis === 1 ? GRAVITY * seconds ** 2 / 2 : 0;

            return from + at(pace, axis) * seconds - pull;
        }));

        const strays = kept.map(({ spot }) => Math.min(...goals.map((goal) => {
            return Math.hypot(...goal.map((place, axis) => place - at(spot, axis)));
        })));

        expect(kept.length).toBeGreaterThan(4);
        expect(Math.max(...strays)).toBeLessThan(1e-5);
    });

    test('a drop is removed at the water level and causes a ripple', () => {
        const drops = new Drops();
        const pond = new Pond();
        drops.trail(UP);

        const lows: number[] = [];

        for (let clock = 0; clock < 3; clock += FRAME) {
            drops.advance(FRAME, pond);
            lows.push(...look(drops).filter(({ pace }) => at(pace, 1) < 0).map(({ spot }) => {
                return at(spot, 1);
            }));
        }

        expect(drops.count).toBe(0);
        expect(Math.min(...lows)).toBeGreaterThan(0);
        expect(pond.count).toBeGreaterThan(0);
    });

    test('the number of drops increases with the speed of the ball', () => {
        const [slow, medium, fast, faster] = [2.5, 5, 8, 11].map(splash);

        expect(slow).toBe(0);
        expect(medium).toBeGreaterThan(0);
        expect(fast).toBeGreaterThan(Number(medium));
        expect(faster).toBeGreaterThan(Number(fast));
        expect(faster).toBeLessThan(DROP_TOTAL);
    });

    test('trail produces the same drops again after clear', () => {
        const drops = new Drops();
        drops.trail(UP);

        const first = [...drops.pack()];
        drops.clear();

        expect(drops.count).toBe(0);

        drops.trail(UP);

        expect([...drops.pack()]).toEqual(first);
    });
});
