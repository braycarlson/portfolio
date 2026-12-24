import { smooth } from '@/explainers/engine/easing';
import type { Pair } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

export const MARKS = 15;
export const MARKS_FIRST = 2;
export const PAID_LONG = 8.6;
export const ROUND = 3.5;

const COIN_AT = 2.5;
const COIN_LONG = 0.95;
const FRANTIC = 0.17;
const FRANTIC_LONG = 1.9;
const PAID_MARK = 10;

export interface Tab {
    readonly coin: number;
    readonly debt: number;
    readonly drawn: readonly Pair[];
    readonly drink: number;
    readonly mark: number;
    readonly reach: number;
    readonly shrug: number;
    readonly stroke: number;
    readonly sweep: number;
}

const BLANK: Pair = Object.freeze([0, 0] as const);
const WHOLE: Pair = Object.freeze([0, 1] as const);

const IDLE: Omit<Tab, 'drawn'> = Object.freeze({
    coin: -1,
    debt: 0,
    drink: 0,
    mark: 0,
    reach: 0,
    shrug: 0,
    stroke: 0,
    sweep: 0,
});

function read_credit(clock: number): Tab {
    assert(clock >= 0, 'time ran backwards');

    const round = Math.floor(clock / ROUND);
    const time = clock - round * ROUND;
    const count = Math.min(MARKS, MARKS_FIRST + round);
    const writes = count < MARKS;
    const stroke = smooth(2.0, 2.4, time);

    return {
        ...IDLE,
        drawn: Array.from({ length: MARKS }, (_, index): Pair => {
            if (index < count) return WHOLE;

            return index === count ? [0, stroke] : BLANK;
        }),
        drink: smooth(0.1, 0.6, time) * (1 - smooth(1.0, 1.5, time)),
        mark: Math.min(count, MARKS - 1),
        reach: writes ? smooth(1.4, 1.95, time) * (1 - smooth(2.55, 3.2, time)) : 0,
        stroke,
    };
}

function read_interest(clock: number): Tab {
    assert(clock >= 0, 'time ran backwards');

    const count = MARKS_FIRST + Math.floor(clock / FRANTIC);
    const share = clock / FRANTIC % 1;

    return {
        ...IDLE,
        debt: Math.min(1, 0.028 * Math.exp(0.52 * Math.max(0, clock - 0.6)) - 0.028),
        drawn: Array.from({ length: MARKS }, (_, index): Pair => {
            if (index < count) return WHOLE;

            return index === count ? [0, share] : BLANK;
        }),
        mark: Math.min(count, MARKS - 1),
        reach: smooth(0, 0.4, clock) * (1 - smooth(FRANTIC_LONG, FRANTIC_LONG + 0.6, clock)),
        shrug: smooth(FRANTIC_LONG + 0.5, FRANTIC_LONG + 1.2, clock),
        stroke: count < MARKS ? share : 1,
    };
}

function read_paid(clock: number): Tab {
    assert(clock >= 0, 'time ran backwards');

    const time = clock % PAID_LONG;
    const drawn = smooth(1.2, 1.6, time);
    const wiped = smooth(5.6, 6.1, time);
    const first = smooth(0.5, 1.1, time) * (1 - smooth(1.7, 2.3, time));
    const second = smooth(4.9, 5.5, time) * (1 - smooth(6.2, 6.9, time));

    return {
        ...IDLE,
        coin: Math.max(-1, (time - COIN_AT) / COIN_LONG),
        drawn: Array.from({ length: MARKS }, (_, index): Pair => (
            index === PAID_MARK ? [wiped, drawn] : BLANK
        )),
        mark: PAID_MARK,
        reach: first + second,
        stroke: time < 4 ? drawn : wiped,
        sweep: smooth(6.3, 6.9, time) * (1 - smooth(7.7, 8.3, time)),
    };
}

export function read_tab(step: number, clock: number): Tab {
    assert(step >= 0, 'the steps are counted from zero');
    assert(clock >= 0, 'time ran backwards');

    if (step === 0) return read_credit(clock);

    return step === 1 ? read_interest(clock) : read_paid(clock);
}
