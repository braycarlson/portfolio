import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { GRAVITY } from '../measures';
import { find_seconds, find_top } from '../mover';
import { create_random, type Random } from '../random';
import type { Vector } from '../vector';

const PARTS = 4000;
const THROWS = 40;

interface Thrown {
    readonly from: Vector;
    readonly to: Vector;
    readonly top: number;
}

interface Way {
    readonly end: number;
    readonly highest: number;
}

function fall({ from, top }: Thrown, seconds: number): Way {
    assert(seconds > 0, 'a throw takes time');
    assert(top > from[1], 'a throw goes up first');

    const part = seconds / PARTS;
    let height = from[1];
    let highest = height;
    let speed = Math.sqrt(2 * GRAVITY * (top - from[1]));

    for (let index = 0; index < PARTS; index += 1) {
        height += speed * part - GRAVITY / 2 * part ** 2;
        speed -= GRAVITY * part;
        highest = Math.max(highest, height);
    }

    return { end: height, highest };
}

function pick_throw(random: Random): Thrown {
    assert(typeof random === 'function', 'a throw is picked by chance');

    const from = [0, 1 + 2 * random(), 0] as const;
    const to = [4 * random(), 1 + 2 * random(), random()] as const;
    const top = Math.max(from[1], to[1]) + 0.05 + 3 * random();
    assert(top > from[1], 'a throw goes up first');

    return { from, to, top };
}

describe('a throw', () => {
    const random = create_random(31);
    const throws = Array.from({ length: THROWS }, () => pick_throw(random));

    test('lasts for as long as a body takes to go up and come down', () => {
        for (const thrown of throws) {
            const { from, to, top } = thrown;
            const { end, highest } = fall(thrown, find_seconds(from, to, top));

            expect(end).toBeCloseTo(to[1], 6);
            expect(highest).toBeCloseTo(top, 4);
        }
    });

    test('that has to last so long goes as high as the one that does', () => {
        for (const { from, to, top } of throws) {
            expect(find_top(from, to, find_seconds(from, to, top))).toBeCloseTo(top, 9);
        }
    });

    test('can not climb further than there is time for', () => {
        expect(() => find_top([0, 0, 0], [1, 3, 0], 0.1)).toThrow();
        expect(() => find_top([0, 3, 0], [1, 0, 0], 0.1)).toThrow();
    });
});
