import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';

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
    assert(name.length > 0, 'the bed name is empty');
    assert(parts !== null, 'the settings of the bed are null');

    return write('bed', name, parts);
}

export function effect(name: string, parts: Partial<Cue> = {}): Cue {
    assert(name.length > 0, 'the effect name is empty');
    assert(parts !== null, 'the settings of the effect are null');

    return write('effect', name, parts);
}

export function music(name: string, parts: Partial<Cue> = {}): Cue {
    assert(name.length > 0, 'the music name is empty');
    assert(parts !== null, 'the settings of the music are null');

    return write('music', name, parts);
}

export function read_due({ every, from }: Cue, time: number, ahead: number): Due | null {
    assert(every >= 0, 'the interval between the rounds is negative');
    assert(Number.isFinite(from), 'the start time of the cue is not finite');
    assert(Number.isFinite(time), 'the time is not finite');
    assert(ahead >= 0, 'the lookahead time is negative');

    const soon = time + ahead - from;

    if (soon < 0) return null;

    const round = every > 0 ? Math.floor(soon / every) : 0;

    return { late: time - from - round * every, round };
}

export function read_level(cue: Cue, moment: Moment): number {
    assert(cue.level >= 0, 'the level of the cue is negative');
    assert(moment.since >= 0, 'the elapsed time is negative');

    const { fall, rise } = cue;
    const risen = rise ? mix(rise.least ?? 0, 1, read_share(rise, moment)) : 1;
    const fallen = fall ? mix(1, fall.least ?? 0, read_share(fall, moment)) : 1;
    const loud = cue.level * risen * fallen;
    assert(loud >= 0, 'the loudness is negative');

    return loud;
}

export function read_wear(count: number): number {
    assert(count >= 0, 'the play count is negative');

    const worn = Math.max(WEAR_LEAST, WEAR ** Math.max(0, count - WEAR_FROM));
    assert(worn <= 1, 'the wear factor is greater than 1');

    return worn;
}

function read_share(span: Span, moment: Moment): number {
    assert(span.from < span.to, 'the end of the span is not after its start');
    assert(moment.started >= 0, 'the scene time is negative');

    const share = smooth(span.from, span.to, moment[span.clock]);
    assert(share >= 0, 'the share is negative');

    return share;
}

function write(kind: Kind, name: string, parts: Partial<Cue>): Cue {
    assert(kind.length > 0, 'the cue kind is empty');
    assert(name.length > 0, 'the cue name is empty');
    assert(parts !== null, 'the settings of the cue are null');

    const cue = { ...PLAIN, clips: [name], ...parts, kind, name };
    assert(cue.clips.length > 0, 'the cue has no clips');
    assert(cue.long > 0, 'the duration of the cue is not positive');
    assert(cue.rounds > 0, 'the number of rounds is not positive');

    return Object.freeze(cue);
}
