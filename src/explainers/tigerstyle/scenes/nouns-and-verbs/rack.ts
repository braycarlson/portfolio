import { mix, smooth } from '@/explainers/engine/easing';
import { at, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BASIS_STILL, spin, turn } from '../../engine/basis';
import type { Cast } from '../../engine/cast';
import type { Now } from '../../engine/scene';

const ACROSS: Vector = Object.freeze([1, 0, 0] as const);
const AHEAD: Vector = Object.freeze([0, 0, 1] as const);
const BACK_LONG = 1.2;
const FIRST = Object.freeze([5, 3, 1, 2, 0, 4]);
const FLIP_LONG = 1.4;
const HANG = 10.35;
const LEANS = Object.freeze([0.5, -0.9, 0.7, -0.6, 0.9, -0.7]);
const PITCH = 3.14;
const PLANE_GAP = 0.76;
const PULLS_ORDER = 4;
const SHIFTS = Object.freeze([0.18, -0.24, 0.26, -0.12, -0.28, 0.24]);
const TOP = 18.75;

export const CASES = 6;
export const PULL = 0.62;

interface Flip {
    readonly from: number;
    readonly late: number;
    readonly to: number;
}

export interface Hung {
    readonly place: Vector;
    readonly turned: number;
}

export class Rack {
    private readonly flips: Flip[];
    private order = 0;

    constructor() {
        this.flips = Array.from({ length: CASES }, () => ({ from: 0, late: FLIP_LONG, to: 0 }));
    }

    public get sorted(): number {
        return this.order;
    }

    public advance({ since, spent, step }: Now): void {
        assert(since >= 0, 'time ran backwards');
        assert(spent >= 0, 'time ran backwards');
        assert(step >= 0, 'the steps are counted from zero');

        for (let index = 0; index < CASES; index += 1) {
            const flip = at(this.flips, index);
            const late = flip.late + spent;
            const due = since >= read_due(step, at(FIRST, index));

            if (!due) {
                this.flips[index] = { ...flip, late };

                continue;
            }

            if (flip.to === step) {
                this.flips[index] = { ...flip, late };

                continue;
            }

            this.flips[index] = { from: read_turned(flip), late: 0, to: step };
        }

        this.order = move_order(this.order, since, spent, step);
    }

    public hang(cast: Cast, time: number): void {
        assert(cast.layout.bones.length > CASES, 'the cast has no cases');
        assert(time >= 0, 'time ran backwards');

        for (let index = 0; index < CASES; index += 1) {
            const { place, turned } = this.read(index);
            const [x, y, z] = place;
            const loose = 1 - this.read_order();
            const lean = at(LEANS, index) * loose + Math.sin(time * 0.9 + index * 1.7) * 0.14;
            const rolled = turn(spin(AHEAD, lean), spin(ACROSS, turned * 180));
            cast.move(`case_${index}`, rolled, place);
            cast.move(`rope_${index}`, BASIS_STILL, [x, y, z]);
            cast.level(`bad_${index}`, { cover: turned < 1 ? 1 : 0 });
            cast.level(`first_${index}`, { cover: turned < 1 ? 0 : 1 });
            cast.level(`then_${index}`, { cover: turned < 1 ? 0 : 1 });
        }
    }

    public read(index: number): Hung {
        assert(index >= 0, 'the cases are counted from zero');
        assert(index < CASES, 'there is no such case');

        const share = this.read_order();
        const slot = mix(at(FIRST, index), index, share);
        const x = HANG + at(SHIFTS, index) * (1 - share);

        return {
            place: [x, TOP - slot * PITCH, (CASES - 1) / 2 * PLANE_GAP - index * PLANE_GAP],
            turned: read_turned(at(this.flips, index)),
        };
    }

    public read_hop(): number {
        const share = at(this.flips, 0).late / 0.62;
        const hop = share < 1 ? 4 * share * (1 - share) : 0;
        assert(hop >= 0, 'a cat never jumps down');

        return hop;
    }

    private read_order(): number {
        const pulls = this.order * PULLS_ORDER;
        const whole = Math.min(PULLS_ORDER - 1, Math.floor(pulls));
        const share = (whole + smooth(0, 0.85, pulls - whole)) / PULLS_ORDER;
        assert(share <= 1, 'the cases are never more than sorted');

        return share;
    }
}

export function find_slot(slot: number): number {
    assert(slot >= 0, 'the places are counted from zero');

    const index = FIRST.indexOf(slot);
    assert(index >= 0, 'no case hangs there');

    return index;
}

function move_order(order: number, since: number, spent: number, step: number): number {
    assert(order >= 0, 'the cases are never less than mixed up');
    assert(since >= 0, 'time ran backwards');
    assert(spent >= 0, 'time ran backwards');
    assert(step >= 0, 'the steps are counted from zero');

    const starts = step === 2 ? 0.3 + PULL * 3 : 0.3;

    if (since < starts) return order;

    const moved = spent / (step === 0 ? BACK_LONG : PULLS_ORDER * PULL);
    const next = step === 2 ? Math.min(1, order + moved) : Math.max(0, order - moved);
    assert(next <= 1, 'the cases are never more than sorted');

    return next;
}

function read_due(step: number, slot: number): number {
    assert(step >= 0, 'the steps are counted from zero');
    assert(slot >= 0, 'the places are counted from zero');

    const due = [0.12 + slot * 0.04, 1 + slot * PULL, 0.3 + slot * PULL / 2][step];
    assert(due !== undefined, 'the scene has no such step');

    return due;
}

function read_turned({ from, late, to }: Flip): number {
    assert(Number.isFinite(from + to), 'a case is turned some way');
    assert(late >= 0, 'time ran backwards');

    if (late >= FLIP_LONG) return to;

    const swing = Math.exp(-late * 5) * (Math.cos(late * 6.5) + Math.sin(late * 6.5) * 0.77);
    const fades = 1 - smooth(FLIP_LONG - 0.4, FLIP_LONG, late);
    const turned = to + (from - to) * swing * fades;
    assert(Number.isFinite(turned), 'a case is turned some way');

    return turned;
}
