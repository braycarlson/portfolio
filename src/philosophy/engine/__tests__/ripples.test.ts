import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Ripples, RIPPLES, type RippleKind } from '../ripples';

const KINDS = Object.freeze(['drop', 'press'] as const);
const STRIDE = 0.02;
const WAVES_LEFT_OUT = 0.014;
const READ_BETWEEN = 0.0125;

const WATER = Object.freeze(new Ripples());

function find_spill(kind: RippleKind, late: number, reach: number = RIPPLES.far_max): number {
    assert(KINDS.includes(kind), 'the ripple kind is unknown');
    assert(late >= 0, 'the age of the ripple is negative');
    assert(reach <= RIPPLES.far_max, 'the reach exceeds the range of the table');

    let moved = 0;
    let net = 0;

    for (let far = STRIDE / 2; far < reach; far += STRIDE) {
        const { height } = WATER.at(kind, far, late);
        moved += Math.abs(height) * far;
        net += height * far;
    }

    assert(moved > 0, 'the moved volume is not positive');

    return Math.abs(net) / moved;
}

describe('Ripples.at', () => {
    test('the height of a drop ripple at time 0 matches the crater function', () => {
        const fars = Array.from({ length: 70 }, (_, index) => 0.07 * index);

        const worst = Math.max(...fars.map((far) => {
            const crater = -(1 - far ** 2) * Math.exp(-(far ** 2));

            return Math.abs(WATER.at('drop', far, 0).height - crater);
        }));

        expect(worst).toBeLessThan(WAVES_LEFT_OUT + READ_BETWEEN);
    });

    test.each(KINDS)('the slope of a %s ripple is the derivative of its height', (kind) => {
        const worst = Math.max(...[1, 3, 8, 15].flatMap((late) => {
            return Array.from({ length: 95 }, (_, index) => 0.5 + 0.31 * index).map((far) => {
                const after = WATER.at(kind, far + 0.08, late).height;
                const before = WATER.at(kind, far - 0.08, late).height;

                return Math.abs((after - before) / 0.16 - WATER.at(kind, far, late).slope);
            });
        }));

        expect(worst).toBeLessThan(0.02);
    });

    test('the net volume of a drop ripple is close to 0', () => {
        expect(Math.max(...[1, 4, 9].map((late) => find_spill('drop', late)))).toBeLessThan(0.01);
    });

    test.each([1, 4, 7])('a press ripple has less net volume at a larger radius, %d s', (late) => {
        const near = find_spill('press', late, RIPPLES.far_max / 2);
        const far = find_spill('press', late);

        expect(far).toBeLessThan(0.65 * near);
        expect(far).toBeLessThan(0.05);
    });
});
