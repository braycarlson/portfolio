import { smooth } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { read_noise } from '../../engine/noise';

export const LETTERS = 16;
export const LONG = 13.8;

const BACK_AT = 9.6;
const PULL_AT = 1.9;

const OFF_AFTER = Object.freeze({ amp: 1.6, lens: 2.5, mike: 2.0, sign: 3.1 } as const);
const ON_AFTER = Object.freeze({ amp: 0.1, lens: 0.5, mike: 0.3, sign: 0.9 } as const);

export interface Cue {
    readonly amp: number;
    readonly close: boolean;
    readonly grasp: number;
    readonly lens: number;
    readonly letters: readonly number[];
    readonly mike: number;
    readonly pulled: number;
    readonly reach: number;
    readonly spark: number;
}

function is_lit(time: number, part: keyof typeof OFF_AFTER, late = 0): boolean {
    assert(Number.isFinite(time), 'the time is out of range');
    assert(part.length > 0, 'a part of the stage has a name');
    assert(late >= 0, 'the power is never ahead of itself');

    if (time < PULL_AT + OFF_AFTER[part] + late) return true;

    return time > BACK_AT + ON_AFTER[part] + late;
}

function read_letter(time: number, letter: number): number {
    assert(Number.isFinite(time), 'the time is out of range');
    assert(letter < LETTERS, 'the sign has sixteen letters');

    const late = read_noise(letter * 3.1) * 1.4;
    const steady = is_lit(time, 'sign', late) ? 1 : 0;
    const off = Math.abs(time - PULL_AT - OFF_AFTER.sign - late);
    const on = Math.abs(time - BACK_AT - ON_AFTER.sign - late);

    if (Math.min(off, on) > 0.34) return steady;

    return read_noise(Math.floor(time * 24) + letter * 17) > 0.5 ? 1 : 0;
}

function read_part(step: number, time: number, part: keyof typeof OFF_AFTER): number {
    assert(step >= 0, 'the steps are counted from zero');
    assert(Number.isFinite(time), 'the time is out of range');
    assert(part.length > 0, 'a part of the stage has a name');

    if (step === 0) return 1;

    if (step > 1) return 0;

    return is_lit(time, part) ? 1 : 0;
}

export function read_cue(step: number, clock: number): Cue {
    assert(step >= 0, 'the steps are counted from zero');
    assert(clock >= 0, 'time ran backwards');

    const time = clock % LONG;
    const pulls = step === 1;
    const steady = step === 0 ? 1 : 0;
    const back = 1 - smooth(BACK_AT - 0.5, BACK_AT, time);

    return {
        amp: read_part(step, time, 'amp'),
        close: pulls && (time < PULL_AT + 0.8 || time > LONG - 1.3),
        grasp: pulls ? smooth(1.05, 1.45, time) * (1 - smooth(BACK_AT, BACK_AT + 0.4, time)) : 0,
        lens: read_part(step, time, 'lens'),
        letters: Array.from({ length: LETTERS }, (_, letter) => (
            pulls ? read_letter(time, letter) : steady
        )),
        mike: read_part(step, time, 'mike'),
        pulled: pulls ? smooth(PULL_AT - 0.06, PULL_AT + 0.2, time) * back : 1 - steady,
        reach: pulls
            ? smooth(0.05, 1.1, time) * (1 - smooth(BACK_AT + 0.4, BACK_AT + 1.4, time))
            : 0,
        spark: pulls && time > PULL_AT ? Math.exp(-3.4 * (time - PULL_AT)) : 0,
    };
}
