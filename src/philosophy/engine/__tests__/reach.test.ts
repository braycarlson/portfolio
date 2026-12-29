import { describe, expect, test } from 'bun:test';
import reach from '../shaders/reach.glsl?raw';
import water from '../shaders/water.glsl?raw';
import { read_constant } from './shader';

const FLOAT_BITS = 24;

describe('the values packed by pack_reach', () => {
    const least = read_constant(reach, 'reach_least');
    const steps = read_constant(reach, 'wet_steps') + 1;

    test('the packed distance is less than one wetness step', () => {
        expect(1 / least).toBeLessThan(1);
    });

    test('the number of wetness steps is a power of 2', () => {
        expect(Number.isInteger(Math.log2(steps))).toBeTrue();
    });

    test('the lowest wetness of water is above the value of a glossy stone', () => {
        const driest = Math.round(read_constant(water, 'wet_least') * (steps - 1));

        expect(driest).toBeGreaterThan(1);
    });

    test('the distance error at seen_far is less than 1 percent', () => {
        const far = read_constant(water, 'seen_far');
        const unit = steps / 2 ** FLOAT_BITS;

        expect(unit * (far + least) ** 2).toBeLessThan(0.01 * far);
    });
});
