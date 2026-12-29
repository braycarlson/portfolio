import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random, type Random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import { find_spot, round_played, type Span } from '../timeline';

const CASES = Object.freeze(Array.from({ length: 60 }, (_, index) => index + 1));
const REACH = 6;

const SHORTEST = Math.min(...PAGES.flatMap(({ kind }, index) => {
    return kind === 'rule' ? find_source(index).scene.seconds : [];
}));

function lay_out(random: Random): readonly Span[] {
    assert(typeof random === 'function', 'a row of names needs a source of chance');

    const total = 1 + Math.floor(5 * random());
    const gap = 9 + 26 * random();
    const spans: Span[] = [];
    let left = 200 * random();

    for (let step = 0; step < total; step += 1) {
        const right = left + 30 + 100 * random();
        spans.push({ left, right });
        left = right + gap;
    }

    return spans;
}

describe('the names of the steps', () => {
    test.each(CASES)('find the moment under the pointer again, case %d', (seed) => {
        const random = create_random(seed);
        const spans = lay_out(random);
        const step = Math.floor(random() * spans.length);
        const { left, right } = at(spans, step);
        const near = 1.01 * REACH / (right - left);
        const share = near + (1 - near) * random();
        const found = find_spot(spans, left + share * (right - left));

        expect(found.step).toBe(step);
        expect(found.share).toBeCloseTo(share, 9);
    });

    test.each(CASES)('start a step when the pointer is near its start, case %d', (seed) => {
        const random = create_random(seed);
        const spans = lay_out(random);
        const step = Math.floor(random() * spans.length);
        const x = at(spans, step).left + REACH * 0.99 * (2 * random() - 1);

        expect(find_spot(spans, x)).toEqual({ share: 0, step });
    });

    test.each(CASES)('hold the end of a step between two names, case %d', (seed) => {
        const random = create_random(seed);
        const spans = lay_out(random);

        for (const [step, { right }] of spans.entries()) {
            const next = spans[step + 1]?.left ?? Infinity;
            const x = Math.min(right + 50, right + (next - REACH - right) * 0.99 * random());

            expect(find_spot(spans, x)).toEqual({ share: 1, step });
        }
    });

    test('end where they end, however far the pointer is dragged', () => {
        const spans = [{ left: 40, right: 110 }, { left: 130, right: 190 }];

        expect(find_spot(spans, -5000)).toEqual({ share: 0, step: 0 });
        expect(find_spot(spans, 5000)).toEqual({ share: 1, step: 1 });
    });
});

describe('the line under the name of a step', () => {
    const FRAMES = 60;

    test.each([
        { changes: 16, handheld: true, name: 105 },
        { changes: FRAMES, handheld: false, name: 150 },
    ])('grows by a pixel at most (handheld: $handheld)', ({ changes, handheld, name }) => {
        const total = Math.round(FRAMES * SHORTEST);
        const played = Array.from({ length: total + 1 }, (_, frame) => frame / total);
        const spots = played.map((share) => round_played(share, handheld));
        const errors = spots.map((spot, frame) => Math.abs(spot - at(played, frame)));
        const steps = spots.slice(1).map((spot, index) => spot - at(spots, index));

        expect(Math.max(...errors) * name).toBeLessThan(0.55);
        expect(at(spots, 0)).toBe(0);
        expect(at(spots, total)).toBe(1);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps) * name).toBeLessThan(1.1);
        expect((new Set(spots).size - 1) / SHORTEST).toBeLessThanOrEqual(changes);
    });
});
