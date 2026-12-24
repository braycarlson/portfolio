import { describe, expect, test } from 'bun:test';
import { create_random } from '@/explainers/engine/random';
import { assert } from '@/utils/assert';
import { transform, type Spectrum } from '../fourier';

const LENGTH = 64;

function create_signal(seed: number): Spectrum {
    assert(Number.isInteger(seed), 'the seed is not a whole number');

    const random = create_random(seed);

    return {
        imaginary: Float64Array.from({ length: LENGTH }, () => 2 * random() - 1),
        real: Float64Array.from({ length: LENGTH }, () => 2 * random() - 1),
    };
}

function transform_slowly({ imaginary, real }: Spectrum): Spectrum {
    assert(real.length === imaginary.length, 'both halves are equally long');

    const slow = { imaginary: new Float64Array(LENGTH), real: new Float64Array(LENGTH) };

    for (let pitch = 0; pitch < LENGTH; pitch += 1) {
        for (let index = 0; index < LENGTH; index += 1) {
            const turn = -2 * Math.PI * pitch * index / LENGTH;
            const [x, y] = [real[index] ?? 0, imaginary[index] ?? 0];
            slow.imaginary[pitch] = (slow.imaginary[pitch] ?? 0)
                + x * Math.sin(turn) + y * Math.cos(turn);
            slow.real[pitch] = (slow.real[pitch] ?? 0)
                + x * Math.cos(turn) - y * Math.sin(turn);
        }
    }

    return slow;
}

describe('the fast transform', () => {
    test.each([1, 2, 3])('gives what the slow one gives, for signal %d', (seed) => {
        const signal = create_signal(seed);
        const slow = transform_slowly(signal);
        transform(signal);

        const strays = [
            ...signal.real.map((value, index) => value - (slow.real[index] ?? 0)),
            ...signal.imaginary.map((value, index) => value - (slow.imaginary[index] ?? 0)),
        ];

        expect(Math.max(...strays.map(Math.abs))).toBeLessThan(1e-12);
    });

    test('refuses a length that can not be halved to the end', () => {
        const odd = { imaginary: new Float64Array(48), real: new Float64Array(48) };

        expect(() => transform(odd)).toThrow();
    });
});
