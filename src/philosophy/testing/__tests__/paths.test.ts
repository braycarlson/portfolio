import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at, type Pair } from '@/philosophy/engine/vector';
import {
    create_route,
    cut_route,
    even_out,
    find_spot,
    go_round,
    measure,
    type Post,
} from '../cast/paths';

const CORNERS = 720;
const POST: Post = Object.freeze({ deep: 20, place: [40, -12] as const, wide: 52 });
const RADIUS = 90;
const TRIES = 2000;

const CIRCLE: readonly Pair[] = Object.freeze(Array.from({ length: CORNERS + 1 }, (_, index) => {
    const angle = (index / CORNERS) ** 2 * Math.PI * 2;

    return [Math.cos(angle) * RADIUS, Math.sin(angle) * RADIUS] as const;
}));

function find_far(point: Pair, post: Post): number {
    assert(point.every(Number.isFinite), 'the point is nowhere');
    assert(Math.min(post.deep, post.wide) > 0, 'the post has no size');

    const far = Math.hypot(
        (point[0] - post.place[0]) / post.wide,
        (point[1] - post.place[1]) / post.deep,
    );

    assert(far >= 0, 'nothing is nearer than the middle');

    return far;
}

describe('going round somebody', () => {
    test('leads every point out of the way, on its own side', () => {
        const random = create_random(3);

        for (let index = 0; index < TRIES; index += 1) {
            const point: Pair = [40 + (random() - 0.5) * 200, -12 + (random() - 0.5) * 80];
            const spot = go_round(point, [POST]);
            expect(find_far(spot, POST)).toBeGreaterThan(1 - 1e-9);
            expect(spot[0]).toBe(point[0]);
            expect(Math.sign(spot[1] + 12)).toBe(Math.sign(point[1] + 12));

            if (find_far(point, POST) >= 1) expect(spot).toEqual(point);
        }
    });

    test('leaves a route on its way when nobody is there', () => {
        expect(go_round([7, 9], [])).toEqual([7, 9]);
    });

    test('keeps every route outside of what stands there', () => {
        for (let seed = 0; seed < 60; seed += 1) {
            const route = create_route({
                deep: [-190, 132],
                points: 40,
                seed,
                span: [-560, 560],
            }, [POST]);

            for (const point of route) {
                expect(find_far(point, POST)).toBeGreaterThan(1 - 1e-9);
            }
        }
    });
});

describe('a route with even steps', () => {
    const even = even_out(CIRCLE, 200);

    test('is as long as the circle it was made from', () => {
        expect(measure(CIRCLE)).toBeCloseTo(2 * Math.PI * RADIUS, 1);
        expect(measure(even)).toBeCloseTo(2 * Math.PI * RADIUS, 0);
    });

    test('begins and ends where the circle does', () => {
        expect(at(even, 0)).toEqual(at(CIRCLE, 0));
        expect(at(even, 199)[0]).toBeCloseTo(at(CIRCLE, CORNERS)[0]);
        expect(at(even, 199)[1]).toBeCloseTo(at(CIRCLE, CORNERS)[1]);
    });

    test('takes the same step every time', () => {
        const step = 2 * Math.PI * RADIUS / 199;

        for (let index = 1; index < even.length; index += 1) {
            const [before, after] = [at(even, index - 1), at(even, index)];
            const length = Math.hypot(after[0] - before[0], after[1] - before[1]);
            expect(Math.abs(length - step)).toBeLessThan(step * 0.01);
        }
    });

    test('can be cut anywhere, and the cut end is on it', () => {
        for (let share = 0; share <= 1; share += 0.05) {
            const part = cut_route(even, share);
            const end = at(part, part.length - 1);
            const [x, z] = find_spot(even, share);
            expect(end[0]).toBeCloseTo(x);
            expect(end[1]).toBeCloseTo(z);
            expect(Math.hypot(x, z)).toBeCloseTo(RADIUS, 1);
        }
    });
});
