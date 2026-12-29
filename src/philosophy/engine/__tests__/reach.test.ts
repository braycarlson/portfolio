import { describe, expect, test } from 'bun:test';
import reach from '../shaders/reach.glsl?raw';
import water from '../shaders/water.glsl?raw';
import { read_constant } from './shader';

const FLOAT_BITS = 24;

describe('a distance and how wet it is there, kept in one number', () => {
    const least = read_constant(reach, 'reach_least');
    const steps = read_constant(reach, 'wet_steps') + 1;

    test('never run into each other', () => {
        expect(1 / least).toBeLessThan(1);
    });

    test('are taken apart without rounding', () => {
        expect(Number.isInteger(Math.log2(steps))).toBeTrue();
    });

    test('never take a glossy stone for water', () => {
        const driest = Math.round(read_constant(water, 'wet_least') * (steps - 1));

        expect(driest).toBeGreaterThan(1);
    });

    test('still tell the farthest things apart', () => {
        const far = read_constant(water, 'seen_far');
        const unit = steps / 2 ** FLOAT_BITS;

        expect(unit * (far + least) ** 2).toBeLessThan(0.01 * far);
    });
});
