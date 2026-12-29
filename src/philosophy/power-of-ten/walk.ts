import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from './content';
import { move_place, type Place } from './place';

export type Mode = 'ended' | 'paused' | 'playing';

export interface WalkState {
    readonly auto: boolean;
    readonly calm: boolean;
    readonly grabbed: boolean;
    readonly mode: Mode;
    readonly place: Place;
    readonly run: number;
}

function find_next(place: Place): Place | null {
    assert(place.step >= 0, 'the step index is negative');

    const next = move_place(place, 1);

    return next?.page === place.page ? next : null;
}

export function end_step(state: WalkState): WalkState {
    assert(state.run >= 0, 'the run index is negative');

    const next = state.auto ? find_next(state.place) : null;

    return next ? visit_place(state, next, true) : { ...state, mode: 'ended' };
}

export function move_step(state: WalkState, stride: number, auto: boolean): WalkState {
    assert(state.run >= 0, 'the run index is negative');
    assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');
    assert(typeof auto === 'boolean', 'the auto flag is not a boolean');

    const wanted = move_place(state.place, stride);

    return wanted ? visit_place(state, wanted, auto) : state;
}

export function pick_step(state: WalkState, step: number): WalkState {
    assert(state.run >= 0, 'the run index is negative');
    assert(step >= 0, 'the step index is negative');

    return visit_place(state, { page: state.place.page, step }, state.auto);
}

export function seek_step(state: WalkState, step: number): WalkState {
    assert(step >= 0, 'the step index is negative');
    assert(step < at(PAGES, state.place.page).steps.length, 'the step index is out of range');

    const { calm, mode, place } = state;

    return {
        ...state,
        mode: mode === 'ended' ? start_mode(calm) : mode,
        place: step === place.step ? place : { page: place.page, step },
    };
}

function start_mode(calm: boolean): Mode {
    assert(typeof calm === 'boolean', 'the calm flag is not a boolean');

    return calm ? 'ended' : 'playing';
}

export function start_walk(place: Place, calm: boolean): WalkState {
    assert(place.step >= 0, 'the step index is negative');
    assert(typeof calm === 'boolean', 'the calm flag is not a boolean');

    return { auto: true, calm, grabbed: false, mode: start_mode(calm), place, run: 0 };
}

export function toggle_play(state: WalkState): WalkState {
    assert(state.run >= 0, 'the run index is negative');

    const { calm, mode, place } = state;

    if (calm) return state;
    if (mode === 'playing') return { ...state, mode: 'paused' };
    if (mode === 'paused') return { ...state, mode: 'playing' };

    return visit_place(state, find_next(place) ?? { page: place.page, step: 0 }, true);
}

export function visit_place(state: WalkState, place: Place, auto: boolean): WalkState {
    assert(state.run >= 0, 'the run index is negative');
    assert(place.step < at(PAGES, place.page).steps.length, 'the step index is out of range');
    assert(typeof auto === 'boolean', 'the auto flag is not a boolean');

    return { ...state, auto, mode: start_mode(state.calm), place, run: state.run + 1 };
}
