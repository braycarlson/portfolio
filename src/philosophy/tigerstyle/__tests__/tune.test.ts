import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { INK_FIELDS } from '../engine/ink';
import { read_swells, Tune, type Sounding } from '../scenes/biodigital-jazz/tune';
import { create_library } from './fakes';

const NOTE_LONG = 1.5;
const STRANDS = 3;

const SOUNDINGS: readonly Sounding[] = Object.freeze([
    { from: [23, 9, 6], grown: 1, loud: 0.8 },
    { from: [27, 15, 5], grown: 0.6, loud: 1 },
]);

function read_places({ ink }: Tune, stroke: number): readonly Vector[] {
    assert(stroke >= 0, 'the strokes are counted from zero');
    assert(ink.painted.length > 0, 'nobody plays');

    const { points } = ink.size;

    return Array.from({ length: points }, (_, point): Vector => {
        const first = (stroke * points + point) * INK_FIELDS;

        return [at(ink.painted, first), at(ink.painted, first + 1), at(ink.painted, first + 2)];
    });
}

afterAll(() => { mock.restore(); });

describe('the melody', () => {
    test.each([0.4, 9, 60, 110])('swells with every note on its first %d units', (end) => {
        const random = create_random(end * 10);
        const spots = Array.from({ length: 14 }, () => random() * 110);
        const swells = read_swells(spots, end);

        for (const [point, swell] of swells.entries()) {
            const far = end * point / (swells.length - 1);

            const heard = spots.reduce((sum, spot) => (
                sum + Math.exp(-(((far - spot) / NOTE_LONG) ** 2))
            ), 0);

            expect(Math.abs(swell - Math.min(1, heard))).toBeLessThan(1e-5);
        }
    });

    test('leaves each horn as one line between two thin ones', () => {
        const tune = new Tune(create_library());
        tune.flow(12.3, 1, SOUNDINGS);

        for (const [voice, { from }] of SOUNDINGS.entries()) {
            const [below, middle, above] = [0, 1, 2].map((strand) => (
                read_places(tune, voice * STRANDS + strand)
            )) as unknown as readonly [readonly Vector[], readonly Vector[], readonly Vector[]];

            expect(distance(at(middle, 0), from)).toBeLessThan(1e-5);

            for (const [point, [x, y, z]] of middle.entries()) {
                const [low, high] = [at(below, point), at(above, point)];

                expect(low[0]).toBe(x);
                expect(high[0]).toBe(x);
                expect((low[1] + high[1]) / 2).toBeCloseTo(y, 4);
                expect(low[2]).toBeCloseTo(z + 0.05, 5);

                if (point > 30) expect(high[1] - low[1]).toBeWithin(0.83, 1.53);
            }
        }
    });

    test('says nothing before a horn is heard', () => {
        const tune = new Tune(create_library());
        tune.flow(12.3, 1, SOUNDINGS.map((sounding) => ({ ...sounding, grown: 0 })));

        expect(tune.ink.painted).toHaveLength(0);
        expect(tune.read_near([10, 25, -12])).toBeNull();
    });
});
