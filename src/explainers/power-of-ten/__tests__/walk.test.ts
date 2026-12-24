import { describe, expect, test } from 'bun:test';
import { create_random, type Random } from '@/explainers/engine/random';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import {
    end_step,
    move_step,
    pick_step,
    seek_step,
    start_walk,
    toggle_play,
    type WalkState,
} from '../walk';

const ACTIONS = 200;
const CASES = Object.freeze(Array.from({ length: 40 }, (_, index) => index + 1));
const GUARD = 200;
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));

const PLACES = Object.freeze(PAGES.flatMap(({ steps }, page) => {
    return steps.map((_, step) => ({ page, step }));
}));

function act(state: WalkState, random: Random): WalkState {
    assert(state.run >= 0, 'the runs are counted from zero');
    assert(typeof random === 'function', 'an action is picked by chance');

    const { steps } = at(PAGES, state.place.page);
    const step = Math.floor(random() * steps.length);
    const stride = random() < 0.5 ? 1 : -1;

    const wanted = [
        end_step(state),
        move_step(state, stride, random() < 0.5),
        pick_step(state, step),
        seek_step(state, step),
        toggle_play(state),
    ];

    return at(wanted, Math.floor(random() * wanted.length));
}

function follow(start: WalkState, go: (state: WalkState) => WalkState): readonly WalkState[] {
    assert(start.run === 0, 'the walk has already begun');
    assert(typeof go === 'function', 'the walk goes on in some way');

    const states = [start];

    for (let guard = 0; guard < GUARD; guard += 1) {
        const last = at(states, states.length - 1);
        const next = go(last);

        if (next === last) return states;
        if (next.place === last.place) return [...states, next];

        states.push(next);
    }

    throw new Error('the walk never ends');
}

describe('a walk', () => {
    test('visits every step of every page once, in both directions', () => {
        const start = start_walk({ page: 0, step: 0 }, false);
        const there = follow(start, (state) => move_step(state, 1, false));
        const end = start_walk(at(PLACES, PLACES.length - 1), false);
        const back = follow(end, (state) => move_step(state, -1, false));
        const returned = back.map((_, index) => at(back, back.length - 1 - index).place);

        expect(there.map(({ place }) => place)).toEqual([...PLACES]);
        expect(returned).toEqual([...PLACES]);
    });

    test.each(NAMED)('plays %s to its end and stays on it', (_, page) => {
        const { steps } = at(PAGES, page);
        const states = follow(start_walk({ page, step: 0 }, false), end_step);
        const last = at(states, states.length - 1);
        const shown = states.slice(0, -1).map(({ place }) => place);

        expect(shown).toEqual(PLACES.filter((place) => place.page === page));
        expect(last.mode).toBe('ended');
        expect(last.place).toEqual({ page, step: steps.length - 1 });
        expect(last.run).toBe(steps.length - 1);
    });

    test('stops after a step that a key asked for, and goes on after a skip', () => {
        const start = start_walk({ page: 1, step: 0 }, false);
        const asked = end_step(move_step(start, 1, false));
        const skipped = end_step(move_step(start, 1, true));

        expect(asked.mode).toBe('ended');
        expect(asked.place.step).toBe(1);
        expect(skipped.mode).toBe('playing');
        expect(skipped.place.step).toBe(2);
    });

    test('goes on from where it stopped, and from the start once it is over', () => {
        const { steps } = at(PAGES, 1);
        const start = start_walk({ page: 1, step: 0 }, false);
        const stopped = end_step(move_step(start, 1, false));
        const over = end_step(pick_step(start, steps.length - 1));

        expect(toggle_play(stopped)).toMatchObject({ auto: true, mode: 'playing' });
        expect(toggle_play(stopped).place).toEqual({ page: 1, step: 2 });
        expect(over.mode).toBe('ended');
        expect(toggle_play(over)).toMatchObject({ auto: true, mode: 'playing' });
        expect(toggle_play(over).place).toEqual({ page: 1, step: 0 });
    });

    test('is where it was after it is paused and played again', () => {
        const start = move_step(start_walk({ page: 3, step: 0 }, false), 1, true);
        const paused = toggle_play(start);

        expect(paused.mode).toBe('paused');
        expect(toggle_play(paused)).toEqual(start);
    });

    test.each(CASES)('always stands on a step, whatever is done, case %d', (seed) => {
        const random = create_random(seed);
        let state = start_walk({ page: 0, step: 0 }, false);

        for (let count = 0; count < ACTIONS; count += 1) {
            const { place, run } = state;
            const { steps } = at(PAGES, place.page);
            const sought = seek_step(state, Math.floor(random() * steps.length));
            const next = act(state, random);

            expect(sought.run).toBe(run);
            expect(sought.place.page).toBe(place.page);
            expect(sought.mode === 'paused').toBe(state.mode === 'paused');
            expect(PLACES).toContainEqual(next.place);
            expect(next.run - run).toBeGreaterThanOrEqual(0);
            expect(next.run - run).toBeLessThanOrEqual(1);

            if (next.run > run) expect(next.mode).toBe('playing');

            state = next;
        }
    });

    test.each(CASES)('never moves by itself for someone who wants no motion, case %d', (seed) => {
        const random = create_random(seed);
        let state = start_walk({ page: 0, step: 0 }, true);

        for (let count = 0; count < ACTIONS; count += 1) {
            expect(state.mode).toBe('ended');
            expect(toggle_play(state)).toBe(state);

            state = act({ ...state, auto: false }, random);
        }
    });
});
