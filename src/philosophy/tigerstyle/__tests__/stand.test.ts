import { describe, expect, test } from 'bun:test';
import { add, at, distance, type Vector } from '@/philosophy/engine/vector';
import { hold_place, STAND_STILL } from '../band/stand';
import { spin } from '../engine/basis';
import { create_spots } from './chance';

const FOOT: Vector = Object.freeze([4, 0.5, -3] as const);
const SHIFT: Vector = Object.freeze([-2, 0, 7] as const);

const PLACES = create_spots(41, 24, 9);

describe('hold_place', () => {
    test('returns the same position for a stand at rest', () => {
        for (const place of PLACES) {
            expect(distance(hold_place(place, STAND_STILL), place)).toBeLessThan(1e-9);
        }
    });

    test('preserves the distances between positions when the stand moves and leans', () => {
        const stand = { foot: FOOT, lean: spin([0.3, 1, -0.5], 37), shift: SHIFT };
        const held = PLACES.map((place) => hold_place(place, stand));
        const moved = add(FOOT, SHIFT);

        expect(distance(hold_place(FOOT, stand), moved)).toBeLessThan(1e-9);

        for (const [index, place] of PLACES.entries()) {
            const other = (index + 1) % PLACES.length;
            const apart = distance(place, at(PLACES, other));

            expect(distance(at(held, index), at(held, other))).toBeCloseTo(apart, 9);
        }
    });

    test('rotates a position around the foot of the stand', () => {
        const stand = { foot: FOOT, lean: spin([0, 0, 1], -90), shift: [0, 0, 0] } as const;
        const tipped = hold_place(add(FOOT, [0, 5, 0]), stand);
        const aside = add(FOOT, [5, 0, 0]);

        expect(distance(tipped, aside)).toBeLessThan(1e-9);
    });

    test('throws for a position that is not finite', () => {
        expect(() => hold_place([Number.NaN, 0, 0], STAND_STILL)).toThrow();
    });
});
