import { describe, expect, test } from 'bun:test';
import { at } from '@/philosophy/engine/vector';
import { find_height, string_up, type Garland } from '../cast/garlands';
import { find_thing } from '../engine/sheets';

const FLAT = find_thing('common', 'cord-12');
const PIECE = 32;

const ROPES: readonly Garland[] = Object.freeze([
    { knots: [[-512, 260], [0, 290], [512, 260]], sag: 44, z: -205 },
    { knots: [[-320, 240], [320, 240]], sag: 60, z: -120 },
    { knots: [[0, 200], [128, 210], [320, 190]], sag: 12, z: 10 },
]);

test('string_up throws if the rope is too steep for its pieces', () => {
    const steep: Garland = { knots: [[0, 200], [64, 210], [320, 190]], sag: 12, z: 10 };
    expect(() => string_up(steep)).toThrow('exceeds the maximum');
});

describe.each(ROPES)('the rope with a sag of $sag', (rope) => {
    test('find_height returns the height of each knot at its position', () => {
        for (const [x, y] of rope.knots) expect(find_height(rope, x)).toBeCloseTo(y);
    });

    test('the middle between 2 knots is lower than their average height by the sag', () => {
        for (let index = 1; index < rope.knots.length; index += 1) {
            const [from, to] = [at(rope.knots, index - 1), at(rope.knots, index)];
            const middle = find_height(rope, (from[0] + to[0]) / 2);
            expect(middle).toBeCloseTo((from[1] + to[1]) / 2 - rope.sag);
        }
    });

    test('each piece starts at the end of the previous piece', () => {
        const pieces = string_up(rope);

        for (let index = 1; index < pieces.length; index += 1) {
            const [before, after] = [at(pieces, index - 1), at(pieces, index)];
            const rise = before.frame - FLAT;
            expect(after.place[0] - before.place[0]).toBe(PIECE);
            expect(after.place[1] - before.place[1]).toBe(rise);
        }
    });
});
