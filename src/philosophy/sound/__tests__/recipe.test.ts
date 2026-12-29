import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { add_bend } from '../modes';
import { cook, loosen, scatter } from '../recipe';
import { create_samples, find_peak } from '../samples';

const MODES = Object.freeze([
    Object.freeze({ gain: 0.5, hertz: 200, ring: 0.4 }),
    Object.freeze({ gain: 0.3, hertz: 900, ring: 0.2 }),
]);

function keep(hertz: number): number {
    assert(hertz > 0, 'the frequency is not positive');

    const bend = { attack: 0.01, fade: 0.1, from: hertz, gain: 1, glide: 0.1, to: hertz };
    const plain = create_samples(2);
    add_bend(plain, bend);
    const cooked = cook({ bends: [bend], seconds: 2 }, create_random(1));

    const [after, before] = [cooked, plain].map((samples) => {
        return samples.reduce((sum, sample) => sum + sample ** 2, 0);
    }) as [number, number];

    const share = after / before;
    assert(share > 0, 'the share of the remaining energy is not positive');

    return share;
}

describe('a recipe', () => {
    test('cook returns a sound that ends with silence', () => {
        const samples = cook({ modes: MODES, seconds: 0.3 }, create_random(3));

        expect(samples[samples.length - 1]).toBeCloseTo(0, 9);
        expect(find_peak(samples.slice(-480))).toBeLessThan(0.05 * find_peak(samples));
    });

    test('cook removes frequencies below the audible range', () => {
        expect(keep(12)).toBeLessThan(0.05);
        expect(keep(110)).toBeGreaterThan(0.9);
        expect(keep(440)).toBeGreaterThan(0.98);
    });

    test('loosen creates the same sound only for the same seed', () => {
        const [first, same, other] = [8, 8, 9].map((seed) => {
            const modes = loosen(MODES, create_random(seed));

            return [...cook({ modes, seconds: 0.3 }, create_random(1))];
        });

        expect(same).toEqual(first);
        expect(other).not.toEqual(first);
    });

    test('loosen changes the pitch by less than 21 cents', () => {
        for (const [index, { gain, hertz, ring }] of loosen(MODES, create_random(6)).entries()) {
            const mode = MODES[index] ?? { gain: 0, hertz: 0, ring: 0 };

            expect(Math.abs(1200 * Math.log2(hertz / mode.hertz))).toBeLessThan(21);
            expect(gain / mode.gain).toBeGreaterThan(0.69);
            expect(gain / mode.gain).toBeLessThan(1.31);
            expect(ring).toBe(mode.ring);
        }
    });

    test('scatter creates most splinters at the beginning', () => {
        const splinters = scatter({
            fade: 0.1,
            gain: 0.5,
            hertz: [400, 3200],
            rings: [0.02, 0.2],
            start: 0.05,
            total: 400,
        }, create_random(7));

        const early = splinters.filter(({ start = 0 }) => start < 0.15).length;
        const pitches = splinters.map(({ hertz }) => hertz);
        const rings = splinters.map(({ ring }) => ring);

        expect(splinters.length).toBe(400);
        expect(Math.min(...pitches)).toBeGreaterThanOrEqual(400);
        expect(Math.max(...pitches)).toBeLessThanOrEqual(3200);
        expect(Math.min(...rings)).toBeGreaterThanOrEqual(0.01);
        expect(Math.max(...rings)).toBeLessThanOrEqual(0.3);
        expect(Math.min(...splinters.map(({ start = 0 }) => start))).toBeGreaterThanOrEqual(0.05);
        expect(early / 400).toBeCloseTo(1 - Math.exp(-1), 1);
    });
});
