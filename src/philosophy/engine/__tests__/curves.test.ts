import { describe, expect, test } from 'bun:test';
import { create_ring_curves, read_ring } from '../curves';

const CURVES = create_ring_curves(60);

const BESSEL = Object.freeze([
    [0, 1, 0],
    [1, 0.7651976866, 0.4400505857],
    [5, -0.1775967713, -0.3275791376],
    [10, -0.2459357645, 0.0434727462],
    [50, 0.0558123277, -0.0975118281],
] as const);

describe('read_ring', () => {
    test.each(BESSEL)('returns the known Bessel values at %d', (far, height, slope) => {
        const [found, steep] = read_ring(CURVES, far);

        expect(Math.abs(found - height)).toBeLessThan(1e-6);
        expect(Math.abs(steep + slope)).toBeLessThan(1e-6);
    });

    test.each([2.404826, 5.520078, 8.653728, 11.791534])('the height is 0 at %d', (far) => {
        expect(Math.abs(read_ring(CURVES, far)[0])).toBeLessThan(5e-4);
    });

    test.each([3.831706, 7.015587, 10.173468])('the slope is 0 at %d', (far) => {
        expect(Math.abs(read_ring(CURVES, far)[1])).toBeLessThan(5e-4);
    });
});
