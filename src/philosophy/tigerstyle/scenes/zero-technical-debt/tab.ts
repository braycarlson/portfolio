import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';

export const MARKS = 20;
export const MARKS_FIRST = 2;
export const PAID_LONG = 8.6;
export const ROUND = 3.5;

const COIN_AT = 2.5;
const COIN_LONG = 0.95;
const FADE_SECONDS = 0.3;
const GROWS_EVERY = 0.1;
const GROWS_FROM = 3.75;
const GROWS_SECONDS = 0.14;
const LEAVE_SECONDS = 0.5;
const PAID_MARK = 10;
const POCKETED = 7.4;
const PULLED = 7;
const REACH_SECONDS = 0.5;
const SHRUG_FROM = 4.3;
const STROKES = 10;
const STROKE_FIRST = 0.46;
const STROKE_LEAST = 0.28;
const STROKE_QUICKER = 0.89;
const STROKE_SHARE = 0.5;
const UNDO_EVERY = 0.02;
const UNDO_FROM = 0.3;
const UNDO_SECONDS = 0.2;
const WIPES_FROM = 4;
const WRITES_FROM = 0.55;

interface Hand {
    readonly done: number;
    readonly mark: number;
    readonly moved: number;
    readonly stroke: number;
}

interface Stroke {
    readonly from: number;
    readonly long: number;
}

export interface Tab {
    readonly coin: number;
    readonly debt: number;
    readonly drawn: readonly Pair[];
    readonly drink: number;
    readonly gleam: number;
    readonly mark: number;
    readonly moved: number;
    readonly pull: number;
    readonly reach: number;
    readonly shrug: number;
    readonly stroke: number;
    readonly sweep: number;
    readonly wipes: boolean;
}

const BLANK: Pair = Object.freeze([0, 0] as const);
const WHOLE: Pair = Object.freeze([0, 1] as const);

export const QUICK: readonly Stroke[] = list_strokes();

export const TAB_FIRST: Tab = Object.freeze({
    coin: -1,
    debt: 0,
    drawn: Object.freeze(Array.from({ length: MARKS }, (_, index) => (
        index < MARKS_FIRST ? WHOLE : BLANK
    ))),
    drink: 0,
    gleam: 0,
    mark: MARKS_FIRST,
    moved: 0,
    pull: 0,
    reach: 0,
    shrug: 0,
    stroke: 0,
    sweep: 0,
    wipes: false,
});

function count_marks({ drawn }: Tab): number {
    assert(drawn.length === MARKS, 'the number of drawn marks is incorrect');

    const short = drawn.findIndex(([from, to]) => from > 0 || to < 1);

    if (short < 0) return MARKS;

    const [from, to] = at(drawn, short);
    const count = short + (from > 0 ? 0 : to);
    assert(count < MARKS, 'the number of marks is too large');

    return count;
}

function leave(start: Tab, clock: number): Tab {
    assert(start.drawn.length === MARKS, 'the number of drawn marks is incorrect');
    assert(clock >= 0, 'the clock is negative');

    const left = 1 - smooth(0, LEAVE_SECONDS, clock);
    const lit = Math.max(0, 1 - clock / FADE_SECONDS);

    return {
        ...start,
        coin: lit > 0 ? start.coin : -1,
        debt: 0,
        drawn: start.drawn.map(([from, to], index): Pair => {
            const since = UNDO_FROM + (MARKS - 1 - index) * UNDO_EVERY;

            return [from, mix(to, from, smooth(since, since + UNDO_SECONDS, clock))];
        }),
        drink: start.drink * left,
        gleam: start.gleam * lit,
        reach: start.reach * left,
        shrug: start.shrug * left,
        sweep: start.sweep * left,
    };
}

function list_strokes(): readonly Stroke[] {
    let from = WRITES_FROM;

    return Object.freeze(Array.from({ length: STROKES }, (_, index): Stroke => {
        const long = Math.max(STROKE_LEAST, STROKE_FIRST * STROKE_QUICKER ** index);
        const stroke = Object.freeze({ from, long });
        from += long;

        return stroke;
    }));
}

function read_credit(clock: number, start: Tab): Tab {
    assert(clock >= 0, 'the clock is negative');
    assert(start.drawn.length === MARKS, 'the number of drawn marks is incorrect');

    const left = leave(start, clock);
    const leaves = left.reach > 0;
    const round = Math.floor(clock / ROUND);
    const time = clock - round * ROUND;
    const count = Math.min(MARKS, MARKS_FIRST + round);
    const writes = count < MARKS;
    const stroke = smooth(2.0, 2.4, time);
    const reach = smooth(1.4, 1.95, time) * (1 - smooth(2.55, 3.2, time));

    return {
        ...left,
        drawn: left.drawn.map((before, index): Pair => {
            if (index < MARKS_FIRST) {
                const since = UNDO_FROM + index * UNDO_SECONDS;
                const [, known] = at(start.drawn, index);

                return [0, Math.max(known, smooth(since, since + UNDO_SECONDS, clock))];
            }

            if (index < count) return WHOLE;

            return index === count && stroke > 0 ? [0, stroke] : before;
        }),
        drink: Math.max(left.drink, smooth(0.1, 0.6, time) * (1 - smooth(1.0, 1.5, time))),
        mark: leaves ? start.mark : Math.min(count, MARKS - 1),
        moved: leaves ? start.moved : 0,
        reach: Math.max(left.reach, writes ? reach : 0),
        stroke: leaves ? start.stroke : stroke,
        wipes: leaves && start.wipes,
    };
}

function read_hand(clock: number, first: number): Hand {
    assert(clock >= 0, 'the clock is negative');
    assert(first >= 0, 'the mark index is negative');
    assert(first <= MARKS - STROKES, 'the mark index is out of range');

    const last = STROKES - 1;
    const begun = QUICK.filter(({ from }) => clock >= from).length;
    const turn = clamp(begun - 1, 0, last);
    const { from, long } = at(QUICK, turn);
    const writes = long * STROKE_SHARE;
    const share = smooth(0, writes, Math.max(0, clock - from));
    const end = at(QUICK, last);

    return {
        done: end.from + end.long * STROKE_SHARE,
        mark: Math.floor(first) + turn,
        moved: turn === last ? 0 : clamp((clock - from - writes) / (long - writes), 0, 1),
        stroke: turn === 0 ? mix(first % 1, 1, share) : share,
    };
}

function read_interest(clock: number, start: Tab): Tab {
    assert(clock >= 0, 'the clock is negative');
    assert(start.drawn.length === MARKS, 'the number of drawn marks is incorrect');

    const left = leave(start, clock);
    const known = count_marks(start);
    const debt = Math.min(1, 0.028 * Math.exp(0.52 * Math.max(0, clock - 0.6)) - 0.028);
    const shrug = Math.max(left.shrug, smooth(SHRUG_FROM, SHRUG_FROM + 0.7, clock));

    const first = Math.min(known, MARKS - STROKES);
    const { done, mark, moved, stroke } = read_hand(clock, first);
    const written = Math.max(known, mark + stroke);
    const grows = Math.floor(first) + STROKES;
    const reached = mix(start.reach, 1, smooth(0, REACH_SECONDS, clock));

    return {
        ...left,
        debt,
        drawn: left.drawn.map((before, index): Pair => {
            const since = GROWS_FROM + (index - grows) * GROWS_EVERY;
            const grown = index < grows ? 0 : smooth(since, since + GROWS_SECONDS, clock);
            const to = Math.max(grown, clamp(written - index, 0, 1));

            return to > 0 ? [0, to] : before;
        }),
        mark,
        moved,
        reach: reached * (1 - smooth(done + 0.1, done + 0.75, clock)),
        shrug,
        stroke,
        wipes: false,
    };
}

function read_paid(clock: number, start: Tab): Tab {
    assert(clock >= 0, 'the clock is negative');
    assert(start.drawn.length === MARKS, 'the number of drawn marks is incorrect');

    const left = leave(start, clock);
    const leaves = left.reach > 0;
    const time = clock % PAID_LONG;
    const drawn = smooth(1.2, 1.6, time);
    const wiped = smooth(5.6, 6.1, time);
    const first = smooth(0.5, 1.1, time) * (1 - smooth(1.7, 2.3, time));
    const second = smooth(4.9, 5.5, time) * (1 - smooth(6.2, 6.9, time));
    const sweep = smooth(6.3, 6.9, time) * (1 - smooth(7.7, 8.3, time));

    return {
        ...left,
        coin: Math.max(-1, (time - COIN_AT) / COIN_LONG),
        drawn: left.drawn.map((before, index): Pair => (
            index === PAID_MARK && drawn > 0 ? [wiped, drawn] : before
        )),
        gleam: 1 - smooth(POCKETED, POCKETED + 0.1, time),
        mark: leaves ? start.mark : PAID_MARK,
        moved: leaves ? start.moved : 0,
        pull: smooth(PULLED, PULLED + 0.5, time),
        reach: Math.max(left.reach, first + second),
        stroke: leaves ? start.stroke : time < WIPES_FROM ? drawn : wiped,
        sweep: Math.max(left.sweep, sweep),
        wipes: leaves ? start.wipes : time >= WIPES_FROM,
    };
}

export function read_tab(step: number, clock: number, start: Tab = TAB_FIRST): Tab {
    assert(step >= 0, 'the step index is negative');
    assert(clock >= 0, 'the clock is negative');
    assert(start.drawn.length === MARKS, 'the number of drawn marks is incorrect');

    if (step === 0) return read_credit(clock, start);

    return step === 1 ? read_interest(clock, start) : read_paid(clock, start);
}
