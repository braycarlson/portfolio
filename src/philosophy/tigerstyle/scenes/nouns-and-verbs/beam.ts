import { assert } from '@/assert';
import { mix_vector, smooth } from '@/philosophy/engine/easing';
import { add, at, type Vector } from '@/philosophy/engine/vector';
import { CASES, find_slot, type Rack } from './rack';

const HALVES = Object.freeze([1.75, 2.9, 3.5, 0.6, 5.3, 3.5]);
const LABEL_LEFT = -6.45;
const MOVE = 0.42;
const STAY = 1.32;
const STAY_CAT = 2.9;

export interface Beam {
    readonly goal: Vector;
    readonly stop: number;
}

export function read_beam(clock: number, rack: Rack, cat: Vector): Beam {
    assert(clock >= 0, 'the clock is negative');
    assert(rack !== null, 'the rack is null');
    assert(cat.length === 3, 'the cat position does not have 3 coordinates');

    const now = clock % (CASES * STAY + STAY_CAT);
    const stop = Math.min(CASES, Math.floor(now / STAY));
    const late = now - stop * STAY;
    const from = read_stop(stop === 0 ? CASES : stop - 1, rack, cat);
    const goal = mix_vector(from, read_stop(stop, rack, cat), smooth(0, MOVE, late));
    const shock = Math.exp(-Math.abs(late - 0.62) * 7) * smooth(0.4, 0.62, late);
    const jump = stop === CASES ? shock : 0;
    const sway: Vector = [
        Math.sin(clock * 1.9) * 0.22 + Math.sin(clock * 47) * jump * 0.2,
        Math.sin(clock * 2.7 + 1) * 0.12 + jump * 1.5,
        0,
    ];

    return { goal: add(goal, sway), stop };
}

export function read_lit({ goal }: Beam, place: Vector, wide: number): number {
    assert(goal.length === 3, 'the goal does not have 3 coordinates');
    assert(place.length === 3, 'the position does not have 3 coordinates');
    assert(wide > 0, 'the width is not positive');

    const across = Math.max(0, Math.abs(goal[0] - place[0]) - wide) * 0.32;
    const apart = Math.hypot(across, (goal[1] - place[1]) * 0.62);
    const lit = 1 - smooth(0.35, 1.5, apart);
    assert(lit >= 0, 'the light level is negative');

    return lit;
}

export function read_middle(index: number, rack: Rack): Vector {
    assert(index >= 0, 'the case index is negative');
    assert(rack !== null, 'the rack is null');

    return add(rack.read(index).place, [LABEL_LEFT + at(HALVES, index), 0, 0.55]);
}

function read_stop(stop: number, rack: Rack, cat: Vector): Vector {
    assert(stop >= 0, 'the stop index is negative');
    assert(rack !== null, 'the rack is null');
    assert(cat.length === 3, 'the cat position does not have 3 coordinates');

    return stop === CASES ? cat : read_middle(find_slot(stop), rack);
}
