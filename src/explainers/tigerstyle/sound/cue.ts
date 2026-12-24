import { mix, smooth } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';

export type ClockName = 'clock' | 'since' | 'started' | 'world';
export type Kind = 'bed' | 'effect' | 'music';

export interface Moment {
    readonly clock: number;
    readonly id: string;
    readonly leaving: boolean;
    readonly since: number;
    readonly started: number;
    readonly step: number;
    readonly still: boolean;
    readonly world: number;
}

export interface Span {
    readonly clock: ClockName;
    readonly from: number;
    readonly least?: number;
    readonly to: number;
}

export interface Cue {
    readonly clips: readonly string[];
    readonly clock: ClockName;
    readonly dry: number;
    readonly every: number;
    readonly fall: Span | null;
    readonly from: number;
    readonly kind: Kind;
    readonly level: number;
    readonly long: number;
    readonly name: string;
    readonly rise: Span | null;
    readonly room: number;
    readonly rounds: number;
}

export interface Due {
    readonly late: number;
    readonly round: number;
}

export type Sheet = readonly (readonly Cue[])[];

const PLAIN = Object.freeze({
    clock: 'clock',
    dry: 1,
    every: 0,
    fall: null,
    from: 0,
    level: 1,
    long: Infinity,
    rise: null,
    room: 1,
    rounds: Infinity,
} as const);
const WEAR = 0.82;
const WEAR_FROM = 2;
const WEAR_LEAST = 0.4;

export function bed(name: string, parts: Partial<Cue> = {}): Cue {
    assert(name.length > 0, 'a bed has a name');
    assert(parts !== null, 'a bed is plain or it has settings');

    return write('bed', name, parts);
}

export function effect(name: string, parts: Partial<Cue> = {}): Cue {
    assert(name.length > 0, 'an effect has a name');
    assert(parts !== null, 'an effect is plain or it has settings');

    return write('effect', name, parts);
}

export function music(name: string, parts: Partial<Cue> = {}): Cue {
    assert(name.length > 0, 'music has a name');
    assert(parts !== null, 'music is plain or it has settings');

    return write('music', name, parts);
}

export function read_due({ every, from }: Cue, time: number, ahead: number): Due | null {
    assert(every >= 0, 'rounds follow each other forwards');
    assert(Number.isFinite(from), 'a cue has a start');
    assert(Number.isFinite(time), 'a clock shows a time');
    assert(ahead >= 0, 'a cue is prepared early, not late');

    const soon = time + ahead - from;

    if (soon < 0) return null;

    const round = every > 0 ? Math.floor(soon / every) : 0;

    return { late: time - from - round * every, round };
}

export function read_level(cue: Cue, moment: Moment): number {
    assert(cue.level >= 0, 'a part is loud or silent');
    assert(moment.since >= 0, 'time ran backwards');

    const { fall, rise } = cue;
    const risen = rise ? mix(rise.least ?? 0, 1, read_share(rise, moment)) : 1;
    const fallen = fall ? mix(1, fall.least ?? 0, read_share(fall, moment)) : 1;
    const loud = cue.level * risen * fallen;
    assert(loud >= 0, 'a part is loud or silent');

    return loud;
}

export function read_wear(count: number): number {
    assert(count >= 0, 'an effect was played some number of times');

    const worn = Math.max(WEAR_LEAST, WEAR ** Math.max(0, count - WEAR_FROM));
    assert(worn <= 1, 'an effect wears out, it does not grow');

    return worn;
}

function read_share(span: Span, moment: Moment): number {
    assert(span.from < span.to, 'a part changes over some time');
    assert(moment.started >= 0, 'time ran backwards');

    const share = smooth(span.from, span.to, moment[span.clock]);
    assert(share >= 0, 'a part changes forwards');

    return share;
}

function write(kind: Kind, name: string, parts: Partial<Cue>): Cue {
    assert(kind.length > 0, 'a cue is of some kind');
    assert(name.length > 0, 'a cue has a name');
    assert(parts !== null, 'a cue is plain or it has settings');

    const cue = { ...PLAIN, clips: [name], ...parts, kind, name };
    assert(cue.clips.length > 0, 'a cue plays at least one clip');
    assert(cue.long > 0, 'a cue takes some time');
    assert(cue.rounds > 0, 'a cue is played at least once');

    return Object.freeze(cue);
}
