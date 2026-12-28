import { describe, expect, test } from 'bun:test';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { follow, survey, walk } from '../engine/path';
import { create_spots } from './chance';

const CORNERS = create_spots(21, 9, 10);
const RADIUS = 7;
const UNEVEN = Object.freeze(Array.from({ length: 49 }, (_, index): Vector => {
    const angle = (index / 48 + Math.sin(index / 48 * Math.PI * 6) * 0.03) * Math.PI * 2;

    return [Math.cos(angle) * RADIUS, 3, Math.sin(angle) * RADIUS];
}));

describe('a path', () => {
    test('passes through every one of its corners', () => {
        for (const [index, corner] of CORNERS.entries()) {
            const passed = follow(CORNERS, index / (CORNERS.length - 1));

            expect(distance(passed, corner)).toBeLessThan(1e-9);
        }
    });

    test('has no corner in it', () => {
        const parts = 4000;
        const spots = Array.from({ length: parts }, (_, index) => follow(CORNERS, index / parts));
        const strides = spots.slice(1).map((spot, index) => distance(at(spots, index), spot));
        const jolts = strides.slice(1).map((stride, index) => (
            Math.abs(stride - at(strides, index))
        ));

        expect(Math.max(...jolts)).toBeLessThan(Math.max(...strides) * 0.02);
    });
});

describe('a road', () => {
    test('around a circle is as long as the circle', () => {
        const { long } = survey(UNEVEN, 400);

        expect(long / (2 * Math.PI * RADIUS)).toBeCloseTo(1, 3);
    });

    test('is walked in even strides, however unevenly its corners lie', () => {
        const { long, places } = survey(UNEVEN, 600);
        const strides = places.slice(1).map((place, index) => distance(at(places, index), place));
        const gaps = UNEVEN.slice(1).map((place, index) => distance(at(UNEVEN, index), place));

        expect(Math.max(...gaps)).toBeGreaterThan(Math.min(...gaps) * 3);
        expect(Math.max(...strides)).toBeLessThan(long / 599 * 1.01);
        expect(Math.min(...strides)).toBeGreaterThan(long / 599 * 0.99);
    });

    test('starts at its first corner and ends at its last', () => {
        const road = survey(CORNERS, 120);
        const [first, last] = [at(CORNERS, 0), at(CORNERS, CORNERS.length - 1)];

        expect(distance(walk(road, 0), first)).toBeLessThan(1e-9);
        expect(distance(walk(road, -5), first)).toBeLessThan(1e-9);
        expect(distance(walk(road, road.long), last)).toBeLessThan(1e-9);
        expect(distance(walk(road, road.long + 5), last)).toBeLessThan(1e-9);
    });
});
