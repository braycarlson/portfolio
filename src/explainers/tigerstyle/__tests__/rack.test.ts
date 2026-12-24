import { describe, expect, test } from 'bun:test';
import { mix } from '@/explainers/engine/easing';
import { create_random } from '@/explainers/engine/random';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { CASES, find_slot, Rack, type Hung } from '../scenes/nouns-and-verbs/rack';
import { FRAME } from './chance';

const STEPS = 3;

function advance(rack: Rack, step: number, seconds: number, watch: () => void = rest): void {
    assert(rack.sorted <= 1, 'the cases are never more than sorted');
    assert(step < STEPS, 'the scene has no such step');
    assert(seconds > 0, 'hanging takes time');
    assert(typeof watch === 'function', 'nobody is watching');

    for (let index = 1; index <= seconds / FRAME; index += 1) {
        const since = index * FRAME;
        rack.advance({ aspect: 1.8, lean: [0, 0], since, spent: FRAME, started: since, step });
        watch();
    }
}

function list(rack: Rack): readonly Hung[] {
    assert(rack.sorted >= 0, 'the cases are never less than mixed up');

    return Array.from({ length: CASES }, (_, index) => rack.read(index));
}

function rest(): void {
    return;
}

describe.each([0, 1, 2])('after a while on step %d', (step) => {
    const rack = new Rack();
    advance(rack, step, 8);
    const heights = list(rack).map(({ place }) => place[1]);

    test('every case hangs in a place of its own', () => {
        const sorted = [...heights].sort((one, other) => other - one);
        const gaps = sorted.slice(1).map((high, index) => at(sorted, index) - high);

        expect(Math.min(...gaps)).toBeGreaterThan(3);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9);
    });

    test('the cases hang in order only once they are sorted', () => {
        const ordered = heights.slice(1).every((high, index) => high < at(heights, index));

        expect(ordered).toBe(step === 2);
        expect(rack.sorted).toBe(step === 2 ? 1 : 0);
    });

    test('every case shows the side that belongs to the step', () => {
        expect(list(rack).map(({ turned }) => turned)).toEqual(heights.map(() => step));
    });
});

test('the case in a place is the one that hangs there at first', () => {
    const cases = list(new Rack());

    for (let slot = 0; slot < CASES; slot += 1) {
        const higher = cases.filter(({ place }) => (
            place[1] > at(cases, find_slot(slot)).place[1]
        ));

        expect(higher).toHaveLength(slot);
    }
});

test('no case ever jumps, however fast someone goes back and forth', () => {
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
