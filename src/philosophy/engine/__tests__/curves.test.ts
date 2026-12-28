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

describe('a ring on the water', () => {
    test.each(BESSEL)('has the known Bessel values %d away', (far, height, slope) => {
        const [found, steep] = read_ring(CURVES, far);

        expect(Math.abs(found - height)).toBeLessThan(1e-6);
        expect(Math.abs(steep + slope)).toBeLessThan(1e-6);
    });

    test.each([2.404826, 5.520078, 8.653728, 11.791534])('is level with the pond at %d', (far) => {
        expect(Math.abs(read_ring(CURVES, far)[0])).toBeLessThan(5e-4);
    });

    test.each([3.831706, 7.015587, 10.173468])('turns around at %d', (far) => {
        expect(Math.abs(read_ring(CURVES, far)[1])).toBeLessThan(5e-4);
    });
});
