import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

export const FINGERS = 10;
export const HAND = 5;
export const KEYS = 45;

const BEAT = 0.5;
const CHORD_LONG = 1.15;
const FADE_RATE = 5;
const HOLD_UNTIL = 12.4;
const MELODY_LONG = 0.62;
const PACE_COUNT = 0.62;
const PACE_STIFF = 0.86;
const RAISE_SECONDS = 0.34;
const RELEASE_SECONDS = 0.12;
const REST_MOST = 1.2;
const ROUNDS = Object.freeze([-1, 0, 1] as const);
const SLIDE_SECONDS = 0.34;
const START_AT = 1.4;
const STRIKE_SECONDS = 0.07;
const SWING_SECONDS = 0.6;

export interface Press {
    readonly finger: number;
    readonly from: number;
    readonly to: number;
}

export interface Stay {
    readonly from: number;
    readonly keys: readonly number[];
    readonly to: number;
}

export interface Piece {
    readonly breath: number;
    readonly fade: number;
    readonly left: readonly Stay[];
    readonly lift: number;
    readonly long: number;
    readonly presses: readonly Press[];
    readonly right: readonly Stay[];
    readonly swing: number;
}

export interface Finger {
    readonly down: number;
    readonly key: number;
    readonly raised: number;
    readonly ring: number;
    readonly rung: number;
    readonly struck: number;
}

interface Place {
    readonly beat: number;
    readonly keys: readonly number[];
}

interface Touch {
    readonly from: number;
    readonly held: number;
    readonly late: number;
}

const CHORDS = Object.freeze([
    { beat: 0, fingers: [5, 7, 9], keys: [27, 28, 29, 30, 31] },
    { beat: 1.66, fingers: [5, 6, 9], keys: [27, 29, 30, 31, 32] },
    { beat: 4, fingers: [5, 7, 9], keys: [30, 31, 32, 33, 34] },
    { beat: 5.66, fingers: [5, 6, 9], keys: [29, 31, 32, 33, 34] },
    { beat: 8, fingers: [5, 6, 7], keys: [27, 29, 30, 31, 32] },
    { beat: 9.66, fingers: [5, 7], keys: [27, 29, 30, 31, 32] },
    { beat: 12, fingers: [5, 7, 9], keys: [29, 30, 31, 32, 33] },
    { beat: 13.66, fingers: [5, 7, 9], keys: [28, 30, 31, 32, 33] },
] as const);

const HELPED: Press = Object.freeze({ finger: 4, from: 9.66 * BEAT, to: 10.4 * BEAT });

const MELODY = Object.freeze([
    [0, 2], [0.66, 1], [1, 0], [1.66, 1], [2, 2], [2.66, 4],
    [4, 1], [4.66, 0], [5, 1], [5.66, 3], [6, 2], [6.66, 4],
    [8, 1], [8.66, 2], [9, 3], [9.66, 1], [10, 2], [10.66, 4],
    [12, 3], [12.66, 2], [13, 1], [13.66, 2], [14, 0], [14.66, 1],
] as const);

const RIGHT = Object.freeze([
    { beat: 0, keys: [19, 20, 21, 22, 23] },
    { beat: 4, keys: [15, 16, 17, 18, 19] },
    { beat: 8, keys: [21, 22, 23, 24, 25] },
    { beat: 12, keys: [17, 18, 19, 20, 21] },
] as const);

const SCALE = Object.freeze([4, 3, 2, 1, 0, 1, 2, 3, 5, 6, 7, 8, 9, 8, 7, 6] as const);

const ACCOMPANIED: readonly Press[] = CHORDS.flatMap(({ beat, fingers }) => (
    fingers.map((finger) => ({
        finger,
        from: beat * BEAT,
        to: (beat + CHORD_LONG) * BEAT,
    }))
));

const SUNG: readonly Press[] = MELODY.map(([beat, finger]) => ({
    finger,
    from: beat * BEAT,
    to: (beat + MELODY_LONG) * BEAT,
}));

const LEFT_STILL: Stay = Object.freeze({ from: 0, keys: [28, 29, 30, 31, 32], to: 0 });
const RIGHT_STILL: Stay = Object.freeze({ from: 0, keys: [18, 19, 20, 21, 22], to: 0 });

const COUNT: Piece = Object.freeze({
    breath: 0,
    fade: 0.02,
    left: [LEFT_STILL],
    lift: 0.10,
    long: 14.6,
    presses: Array.from({ length: FINGERS }, (_, finger) => ({
        finger,
        from: START_AT + finger * PACE_COUNT,
        to: HOLD_UNTIL,
    })),
    right: [RIGHT_STILL],
    swing: 0,
});

const FLOW: Piece = Object.freeze({
    breath: 0.5,
    fade: 0.9,
    left: write_stays(CHORDS, ACCOMPANIED, 16 * BEAT),
    lift: 0.07,
    long: 16 * BEAT,
    presses: [...SUNG, HELPED, ...ACCOMPANIED],
    right: write_stays(RIGHT, [...SUNG, HELPED], 16 * BEAT),
    swing: 0.32,
});

const STIFF: Piece = Object.freeze({
    breath: 0,
    fade: 1.6,
    left: [LEFT_STILL],
    lift: 0.30,
    long: SCALE.length * PACE_STIFF,
    presses: SCALE.map((finger, index) => ({
        finger,
        from: (index + 0.6) * PACE_STIFF,
        to: (index + 1.1) * PACE_STIFF,
    })),
    right: [RIGHT_STILL],
    swing: 0,
});

export const PIECES: readonly Piece[] = Object.freeze([COUNT, STIFF, FLOW]);

export function read_finger(piece: Piece, finger: number, clock: number): Finger {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the finger index is out of range');
    assert(Number.isFinite(clock), 'the clock is not finite');

    const key = read_place(piece, finger, clock);
    let down = 0;
    let raised = 0;
    let ring = 0;
    let rung = key;
    let struck = 0;

    for (const { from, held, late } of read_touches(piece, finger, clock)) {
        const pressed = smooth(-STRIKE_SECONDS, 0.02, late);
        const early = smooth(-RAISE_SECONDS, -STRIKE_SECONDS, late);
        down = Math.max(down, pressed * (1 - smooth(held, held + RELEASE_SECONDS, late)));
        raised = Math.max(raised, early * (1 - pressed));

        if (late < 0) continue;

        const left = Math.exp(-late * piece.fade - Math.max(0, late - held) * FADE_RATE);

        if (left < ring) continue;

        ring = left;
        rung = read_place(piece, finger, from);
        struck = late;
    }

    return { down, key, raised, ring, rung, struck };
}

export function read_place(piece: Piece, finger: number, clock: number): number {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the finger index is out of range');
    assert(Number.isFinite(clock), 'the clock is not finite');

    const time = clock - Math.floor(clock / piece.long) * piece.long;
    const stays = finger < HAND ? piece.right : piece.left;
    let key = at(at(stays, 0).keys, finger % HAND);

    for (const { from, keys, to } of stays.slice(1)) {
        key = mix(key, at(keys, finger % HAND), smooth(from, to, time));
    }

    return clamp(key, 0, KEYS - 1);
}

export function read_swing(piece: Piece, first: number, clock: number): number {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(first % HAND === 0, 'the finger index is not the first of a hand');
    assert(Number.isFinite(clock), 'the clock is not finite');

    if (piece.swing === 0) return 0;

    const touches = Array.from({ length: HAND }, (_, finger) => (
        read_touches(piece, first + finger, clock)
    )).flat();
    const passed = touches.filter(({ late }) => late >= 0);
    const free = Math.min(REST_MOST, ...passed.map(({ held, late }) => late - held));
    const soon = Math.min(REST_MOST, ...touches.map(({ late }) => (
        late < 0 ? Math.max(0, -late - STRIKE_SECONDS) : REST_MOST
    )));

    if (free <= 0) return 0;

    const gap = free + soon;
    const tall = piece.swing * Math.min(1, gap / SWING_SECONDS);
    const swung = tall * Math.sin(Math.PI * free / gap) ** 2;
    assert(swung <= piece.swing, 'the swing exceeds its maximum');

    return swung;
}

function read_touches(piece: Piece, finger: number, clock: number): readonly Touch[] {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the finger index is out of range');
    assert(Number.isFinite(clock), 'the clock is not finite');

    const now = Math.floor(clock / piece.long);

    return piece.presses.filter((press) => press.finger === finger).flatMap(({ from, to }) => (
        ROUNDS
            .map((round) => (now + round) * piece.long + from)
            .filter((start) => start >= 0)
            .map((start) => ({ from, held: to - from, late: clock - start }))
    ));
}

function write_stays(
    places: readonly Place[],
    presses: readonly Press[],
    long: number,
): readonly Stay[] {
    assert(places.length > 0, 'the list of places is empty');
    assert(presses.length > 0, 'the list of presses is empty');
    assert(long > 0, 'the duration is not positive');

    const { keys: home } = at(places, 0);
    const last = { beat: long / BEAT, keys: home };

    return [...places, last].map(({ beat, keys }) => {
        const to = beat * BEAT - STRIKE_SECONDS;
        const held = presses.filter((press) => press.from < to).map((press) => press.to);

        return { from: Math.min(to, Math.max(to - SLIDE_SECONDS, ...held)), keys, to };
    });
}
