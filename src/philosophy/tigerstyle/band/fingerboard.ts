import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { write_line, type Line, type Note, type Reading } from './score';

export const STRINGS = 4;

const APART = Object.freeze([-0.30, -0.10, 0.10, 0.30] as const);
const HOOK = 0.08;
const LANDS = 0.17;
const LIFT = 0.20;
const MOVE_SECONDS = 0.22;
const OPEN = Object.freeze([28, 33, 38, 43] as const);
const PLUCK_DEEP = 0.07;
const PLUCK_HIGH = 9.05;
const REACHES = Object.freeze([0, 0, 1, 1, 2] as const);
const RELEASED = 0.3;
const STRING_LONG = 10.6;
const STRING_LOW = 5.35;
const STROKE_SECONDS = 0.11;

export interface Stopped extends Note {
    readonly place: number;
    readonly stop: number;
    readonly string: number;
}

export interface Stroke {
    readonly goal: Vector;
    readonly pulled: number;
}

export function finger_bass({ every, items }: Line): Line<Stopped> {
    assert(items.length > 0, 'there is nothing to play');
    assert(every >= 0, 'a line goes round forwards');

    const stopped = items.map((note): Stopped => {
        const string = OPEN.filter((open) => open <= note.pitch).length - 1;
        const stop = note.pitch - at(OPEN, string);
        assert((stop === 0) === (note.finger === 0), 'an open string takes no finger');

        return { ...note, place: stop - at(REACHES, note.finger), stop, string };
    });
    const ahead = [...stopped, ...stopped];

    return write_line(stopped.map((note, index) => {
        if (note.finger > 0) return note;

        const after = ahead.slice(index).find(({ finger }) => finger > 0);

        return { ...note, place: after?.place ?? 1 };
    }), every);
}

export function read_pluck({ last, late, next, soon }: Reading<Stopped>): Stroke {
    assert(last.force <= 1, 'nobody plays harder than hard');
    assert(late >= 0, 'a string is heard after it is pulled');
    assert(next.string < STRINGS, 'a bass has four strings');
    assert(soon >= 0, 'the next note is still to come');

    const gap = late + soon;
    const long = Math.min(STROKE_SECONDS, gap * 0.35);
    const lead = Math.min(gap - long, long + MOVE_SECONDS);
    const moved = smooth(-lead, -long, -soon);
    const let_go = 1 - clamp(1 - late / long, 0, 1) ** 2;
    const hooked = clamp(1 - soon / long, 0, 1) ** 2;
    const [from, high, low] = read_string(last.string, PLUCK_HIGH);
    const [to] = read_string(next.string, PLUCK_HIGH);
    const landed = from - LANDS * mix(0.5, 1, last.force) * let_go;
    const lifted = 4 * moved * (1 - moved) * LIFT;

    return {
        goal: [
            mix(landed, to + HOOK * (1 - hooked), moved),
            high,
            low - PLUCK_DEEP + lifted,
        ],
        pulled: mix(mix(RELEASED, 1, let_go), RELEASED * hooked, moved),
    };
}

export function read_stop(stop: number): number {
    assert(stop >= 0, 'a string is not longer than itself');

    const high = STRING_LOW + STRING_LONG * 2 ** (-stop / 12);
    assert(high > STRING_LOW, 'a string is stopped above the bridge');

    return high;
}

export function read_string(string: number, high: number): Vector {
    assert(string >= 0, 'the strings are counted from zero');
    assert(string < STRINGS, 'a bass has four strings');
    assert(high >= STRING_LOW, 'a string ends at the bridge');

    const share = (high - STRING_LOW) / STRING_LONG;

    return [at(APART, string) * mix(1.25, 0.55, share), high, mix(1.72, 0.44, share)];
}
