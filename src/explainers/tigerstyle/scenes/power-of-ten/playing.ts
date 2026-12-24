import { clamp, mix, smooth } from '@/explainers/engine/easing';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

export const FINGERS = 10;
export const HAND = 5;
export const KEYS = 45;

const BEAT = 0.5;
const FADE_RATE = 5;
const START_AT = 1.4;
const HOLD_UNTIL = 12.4;
const PACE_COUNT = 0.62;
const PACE_STIFF = 0.86;
const RAISE_SECONDS = 0.34;
const RELEASE_SECONDS = 0.12;
const ROUNDS = Object.freeze([-1, 0, 1] as const);
const SLIDE_SECONDS = 0.34;
const STRIKE_SECONDS = 0.07;

export interface Press {
    readonly finger: number;
    readonly from: number;
    readonly to: number;
}

export interface Stay {
    readonly from: number;
    readonly key: number;
}

export interface Piece {
    readonly fade: number;
    readonly left: readonly Stay[];
    readonly lift: number;
    readonly long: number;
    readonly presses: readonly Press[];
    readonly right: readonly Stay[];
}

export interface Finger {
    readonly down: number;
    readonly key: number;
    readonly raised: number;
    readonly ring: number;
    readonly rung: number;
    readonly struck: number;
}

interface Touch {
    readonly from: number;
    readonly held: number;
    readonly late: number;
}

const CHORDS = Object.freeze([
    Object.freeze([0, 5, 7, 9] as const),
    Object.freeze([1.66, 5, 7, 8] as const),
    Object.freeze([4, 5, 7, 9] as const),
    Object.freeze([5.66, 6, 7, 9] as const),
    Object.freeze([8, 5, 7, 9] as const),
    Object.freeze([9.66, 5, 7, 8] as const),
    Object.freeze([12, 5, 6, 9] as const),
    Object.freeze([13.66, 5, 7, 9] as const),
]);

const MELODY = Object.freeze([
    [0, 2], [0.66, 1], [1, 0], [1.66, 1], [2, 2], [2.66, 4],
    [4, 1], [4.66, 0], [5, 1], [5.66, 3], [6, 2], [6.66, 4],
    [8, 0], [8.66, 1], [9, 2], [9.66, 0], [10, 1], [10.66, 3],
    [12, 3], [12.66, 2], [13, 1], [13.66, 2], [14, 0], [14.66, 1],
] as const);

const SCALE = Object.freeze([4, 3, 2, 1, 0, 1, 2, 3, 5, 6, 7, 8, 9, 8, 7, 6] as const);

const COUNT: Piece = Object.freeze({
    fade: 0.02,
    left: [{ from: 0, key: 30 }],
    lift: 0.10,
    long: 14.6,
    presses: Array.from({ length: FINGERS }, (_, finger) => ({
        finger,
        from: START_AT + finger * PACE_COUNT,
        to: HOLD_UNTIL,
    })),
    right: [{ from: 0, key: 13 }],
});

const FLOW: Piece = Object.freeze({
    fade: 0.9,
    left: [
        { from: 0, key: 31 },
        { from: 3.5, key: 34 },
        { from: 7.5, key: 30 },
        { from: 11.5, key: 33 },
        { from: 15.5, key: 31 },
    ].map(({ from, key }) => ({ from: from * BEAT, key })),
    lift: 0.07,
    long: 16 * BEAT,
    presses: [
        ...MELODY.map(([beat, finger]) => ({
            finger,
            from: beat * BEAT,
            to: (beat + 0.52) * BEAT,
        })),
        ...CHORDS.flatMap(([beat, ...fingers]) => fingers.map((finger) => ({
            finger,
            from: beat * BEAT,
            to: (beat + 1.1) * BEAT,
        }))),
    ],
    right: [
        { from: 0, key: 14 },
        { from: 3.86, key: 10 },
        { from: 7.86, key: 17 },
        { from: 11.86, key: 12 },
        { from: 15.86, key: 14 },
    ].map(({ from, key }) => ({ from: from * BEAT, key })),
});

const STIFF: Piece = Object.freeze({
    fade: 1.6,
    left: [{ from: 0, key: 30 }],
    lift: 0.30,
    long: SCALE.length * PACE_STIFF,
    presses: SCALE.map((finger, index) => ({
        finger,
        from: (index + 0.6) * PACE_STIFF,
        to: (index + 1.1) * PACE_STIFF,
    })),
    right: [{ from: 0, key: 13 }],
});

export const PIECES: readonly Piece[] = Object.freeze([COUNT, STIFF, FLOW]);

export function read_finger(piece: Piece, finger: number, clock: number): Finger {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the player has ten fingers');
    assert(clock >= 0, 'the piece starts at zero');

    const offset = finger < HAND ? finger - 2 : finger - HAND - 2;
    const key = read_hand(piece, finger, clock) + offset;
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
        rung = read_hand(piece, finger, from) + offset;
        struck = late;
    }

    return { down, key, raised, ring, rung, struck };
}

export function read_hand(piece: Piece, finger: number, clock: number): number {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the player has ten fingers');
    assert(clock >= 0, 'the piece starts at zero');

    const time = clock % piece.long;
    const stays = finger < HAND ? piece.right : piece.left;
    let key = at(stays, 0).key;

    for (const stay of stays) {
        key = mix(key, stay.key, smooth(stay.from - SLIDE_SECONDS, stay.from, time));
    }

    return clamp(key, 0, KEYS - 1);
}

function read_touches(piece: Piece, finger: number, clock: number): readonly Touch[] {
    assert(piece.presses.length > 0, 'the piece has no notes');
    assert(finger < FINGERS, 'the player has ten fingers');
    assert(clock >= 0, 'the piece starts at zero');

    const time = clock % piece.long;

    return piece.presses.filter((press) => press.finger === finger).flatMap(({ from, to }) => (
        ROUNDS
            .map((round) => ({ from, held: to - from, late: time - from + round * piece.long }))
            .filter(({ late }) => late <= clock)
    ));
}
