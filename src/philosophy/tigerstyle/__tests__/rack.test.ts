import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import { CASES, find_slot, Rack, type Hung } from '../scenes/nouns-and-verbs/rack';
import { FRAME } from './chance';

const STEPS = 3;

function advance(rack: Rack, step: number, seconds: number, watch: () => void = rest): void {
    assert(rack.sorted <= 1, 'the sorted share is greater than 1');
    assert(step < STEPS, 'the step index is out of range');
    assert(seconds > 0, 'the number of seconds is not positive');
    assert(typeof watch === 'function', 'the watch callback is not a function');

    for (let index = 1; index <= seconds / FRAME; index += 1) {
        const since = index * FRAME;
        rack.advance({ aspect: 1.8, lean: [0, 0], since, spent: FRAME, started: since, step });
        watch();
    }
}

function list(rack: Rack): readonly Hung[] {
    assert(rack.sorted >= 0, 'the sorted share is negative');

    return Array.from({ length: CASES }, (_, index) => rack.read(index));
}

function rest(): void {
    return;
}

describe.each([0, 1, 2])('the rack after 8 seconds on step %d', (step) => {
    const rack = new Rack();
    advance(rack, step, 8);
    const heights = list(rack).map(({ place }) => place[1]);

    test('the cases hang at different heights with equal gaps', () => {
        const sorted = [...heights].sort((one, other) => other - one);
        const gaps = sorted.slice(1).map((high, index) => at(sorted, index) - high);

        expect(Math.min(...gaps)).toBeGreaterThan(3);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9);
    });

    test('the cases are in order only on the last step', () => {
        const ordered = heights.slice(1).every((high, index) => high < at(heights, index));

        expect(ordered).toBe(step === 2);
        expect(rack.sorted).toBe(step === 2 ? 1 : 0);
    });

    test('each case is turned to the side of the step', () => {
        expect(list(rack).map(({ turned }) => turned)).toEqual(heights.map(() => step));
    });
});

test('find_slot returns the case that hangs in a slot at the start', () => {
    const cases = list(new Rack());

    for (let slot = 0; slot < CASES; slot += 1) {
        const higher = cases.filter(({ place }) => (
            place[1] > at(cases, find_slot(slot)).place[1]
        ));

        expect(higher).toHaveLength(slot);
    }
});

test('the cases move without jumps when the step changes quickly', () => {
    const random = create_random(81);
    const rack = new Rack();
    let before = list(rack);
    let step = 0;

    for (let click = 0; click < 60; click += 1) {
        step = Math.min(STEPS - 1, Math.floor(random() * STEPS));

        advance(rack, step, mix(0.05, 4, random() ** 2), () => {
            const now = list(rack);

            for (const [index, { place, turned }] of now.entries()) {
                const last = at(before, index);

                expect(Math.abs(place[0] - last.place[0])).toBeLessThan(0.05);
                expect(Math.abs(place[1] - last.place[1])).toBeLessThan(0.5);
                expect(Math.abs(turned - last.turned)).toBeLessThan(0.2);
                expect(turned).toBeGreaterThan(-0.6);
                expect(turned).toBeLessThan(2.6);
            }

            before = now;
        });
    }
});
