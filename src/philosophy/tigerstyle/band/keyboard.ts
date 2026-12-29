import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, normalize, type Vector } from '@/philosophy/engine/vector';
import { read_hands } from './music';
import {
    NEVER,
    read_line,
    write_line,
    type Line,
    type Note,
    type Part,
    type Reading,
    type Timed,
} from './score';
import type { Arm, Figure, Held, Side } from '../engine/figure';

export const FINGERS = 5;
export const KEY_DIP = 0.075;
export const KEY_STEP = 0.235;

const AHEAD: Vector = Object.freeze([0, 0, 1] as const);
const ARCH_SECONDS = 0.4;
const BENDS = Object.freeze([[12, 18], [48, 28], [56, 34], [48, 28], [34, 20]] as const);
const CHORD_SECONDS = 0.12;
const DEEP = 3.3;
const DIP_MOST = 0.08;
const HANDS_APART = 2.1;
const HANDS_TURN = 0.12;
const HOVER = 0.07;
const KEYS_WIDE = 45 * KEY_STEP;
const MIDDLE = 69;
const LIFT = 0.16;
const OCTAVE = 7;
const PASS_HIGH = 0.4;
const PITCHES = 12;
const PLACES = Object.freeze([0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6] as const);
const PRESS_SECONDS = 0.05;
const RELEASE_SECONDS = 0.07;
const REST = 2.2;
const SHARP_HIGH = 0.13;
const THUMB_FIRM = 0.25;
const TRAVEL_MOST = 0.42;

interface Travel {
    readonly moved: number;
    readonly until: number;
}

export interface Tip {
    readonly down: number;
    readonly high: number;
    readonly raised: number;
    readonly x: number;
}

export interface Reach {
    readonly across: number;
    readonly high: number;
    readonly lift: number;
    readonly tips: readonly Tip[];
    readonly top: number;
}

export interface Key {
    readonly high: number;
    readonly late: number;
    readonly pressed: boolean;
    readonly x: number;
}

export interface Chord extends Timed {
    readonly across: number;
    readonly force: number;
    readonly keys: readonly Key[];
}

export type Hands = Readonly<Record<Side, Line<Chord>>>;

export function finger_piano({ every, items }: Line): Hands {
    assert(items.length > 0, 'the list of items is empty');
    assert(every >= 0, 'the loop length is negative');

    return {
        Left: write_line(find_chords(items.filter(({ finger }) => finger < 0)), every),
        Right: write_line(find_chords(items.filter(({ finger }) => finger > 0)), every),
    };
}

export function read_reach(side: Side, { line, time }: Part<Chord>, energy: number): Reach {
    assert(side.length > 0, 'the side is empty');
    assert(line.items.length > 0, 'the line has no items');
    assert(Number.isFinite(time), 'the time is not finite');
    assert(energy >= 0, 'the energy is negative');
    assert(energy <= 1, 'the energy is greater than 1');

    const hand = side === 'Left' ? 1 : -1;
    const reading = read_line(line, time);
    const { last, late, next, soon } = reading;
    const gap = late + soon;
    const far = Math.abs(next.across - last.across);
    const lead = Math.min(TRAVEL_MOST, 0.08 + far * 0.3, gap * 0.75);
    const until = Math.min(last.long, gap - lead * Math.min(1, far / KEY_STEP));
    const moved = smooth(-lead, -Math.min(lead * 0.5, PRESS_SECONDS), -soon);
    const free = Math.max(0.001, gap - until);
    const share = clamp((late - until) / free, 0, 1);
    const arch = Math.max(0, Math.sin(Math.PI * share ** 1.4)) ** 1.2;
    const strong = smooth(0.6, 0.75, next.force);
    const tall = 0.30 + 1.30 * next.force + 0.3 * Math.min(1, far) + 0.9 * strong;
    const idle = smooth(0.4, 1.2, late - until) * smooth(0.4, 1.2, soon);
    const plays = read_hands(energy) * (1 - idle);
    const there = smooth(0.96, 1, plays);
    const over = arch * tall * Math.min(1, free / ARCH_SECONDS) * plays;

    return {
        across: mix(hand * REST, mix(last.across, next.across, moved), plays),
        high: over + 4 * idle * (1 - idle) * PASS_HIGH * energy,
        lift: LIFT,
        tips: last.keys.map((key, finger): Tip => {
            const tip = read_tip(reading, finger, { moved, until });
            const rested = hand * (REST + (finger - 2) * KEY_STEP);

            return {
                down: tip.down * there,
                high: tip.high * plays,
                raised: tip.raised * plays,
                x: mix(rested, tip.x, plays),
            };
        }),
        top: 0,
    };
}

export function reach_keys(figure: Figure, side: Side, reach: Reach): Arm {
    assert(figure !== null, 'the figure is null');
    assert(side.length > 0, 'the side is empty');
    assert(reach.tips.length === FINGERS, 'the reach does not have 5 fingertips');
    assert(reach.high >= 0, 'the height of the hand is negative');

    const { across, high, lift, tips, top } = reach;
    const hand = side === 'Left' ? 1 : -1;
    const fars = tips.map(({ x }, finger) => (
        Math.abs(x - across - hand * (finger - 2) * KEY_STEP)
    ));
    const hung = smooth(0.3, 1.2, high);
    const inward = Math.max(...tips.map((tip) => tip.high)) * 1.2;
    const turned = (across - hand * HANDS_APART) * HANDS_TURN - hand * 0.05;
    const wide = smooth(0.1, 0.5, at(fars, 0)) * 0.25;
    const held: Held = {
        curls: [],
        palm: normalize([hand * -0.10, -1, 0.10 + hung * 0.12]),
        place: [across + hand * 0.02, top + 0.62 + high, 2.95 + wide + inward - hung * 0.1],
        spread: 0,
        thumb: [16, -6],
        way: normalize([turned, -0.02 - hung * 0.2, 1]),
    };
    const curls = tips.map(({ down, high: raise, raised, x }, finger) => {
        const over = HOVER * (1 - down) + lift * raised - KEY_DIP * 0.8 * down;
        const flat = finger === 0 ? 0 : smooth(0.06, 0.36, at(fars, finger));
        const [second, third] = at(BENDS, finger);

        return figure.touch(side, held, {
            bent: [mix(second, 18, flat), mix(third, 10, flat)],
            finger,
            goal: [
                x,
                top + Math.max(over + raise + high * 0.8 * (1 - down), high - DIP_MOST),
                DEEP,
            ],
            pad: 0.06,
            slides: AHEAD,
        });
    });

    return { ...held, curls, pole: [hand * 0.3, -1, -0.3] };
}

function find_chords(notes: readonly Note[]): readonly Chord[] {
    assert(notes.length > 0, 'the list of notes is empty');
    assert(notes.every(({ finger }) => finger !== 0), 'a note has no finger');

    const chords: Note[][] = [];
    let chord: Note[] = [];
    let start = -NEVER;

    for (const note of notes) {
        if (note.from - start >= CHORD_SECONDS) {
            chord = [];
            chords.push(chord);
            start = note.from;
        }

        chord.push(note);
    }

    return chords.map(write_chord);
}

function read_key(pitch: number): number {
    assert(Number.isInteger(pitch), 'the pitch is not an integer');

    const place = Math.floor(pitch / PITCHES) * OCTAVE + at(PLACES, pitch % PITCHES);
    const middle = Math.floor(MIDDLE / PITCHES) * OCTAVE + at(PLACES, MIDDLE % PITCHES);
    const x = (middle - place) * KEY_STEP;
    assert(Math.abs(x) <= KEYS_WIDE / 2, 'the key is outside the keyboard');

    return x;
}

function read_raise(ahead: number): number {
    assert(Number.isFinite(ahead), 'the time relative to the strike is not finite');

    const raised = smooth(-0.18, -0.07, ahead) * (1 - smooth(-0.06, 0, ahead));
    assert(raised <= 1, 'the lift of the finger is greater than 1');

    return raised;
}

function read_tip(reading: Reading<Chord>, finger: number, { moved, until }: Travel): Tip {
    assert(reading.late >= 0, 'the time since the last chord is negative');
    assert(finger < FINGERS, 'the finger index is out of range');
    assert(moved >= 0, 'the progress of the hand movement is negative');
    assert(until >= 0, 'the release time is negative');

    const { late, soon } = reading;
    const [last, next] = [at(reading.last.keys, finger), at(reading.next.keys, finger)];
    const [ahead, behind] = [-soon - next.late, late - last.late];
    const held = smooth(-PRESS_SECONDS, 0, behind)
        * (1 - smooth(until - RELEASE_SECONDS, until, late));
    const struck = smooth(-PRESS_SECONDS, 0, ahead);

    return {
        down: Math.max(last.pressed ? held : 0, next.pressed ? struck : 0),
        high: mix(last.high, next.high, moved),
        raised: Math.max(
            last.pressed ? read_raise(behind) : 0,
            next.pressed ? read_raise(ahead) : 0,
        ),
        x: mix(last.x, next.x, moved),
    };
}

function write_chord(notes: readonly Note[]): Chord {
    assert(notes.length > 0, 'the chord has no notes');
    assert(notes.length <= FINGERS, 'the chord has more than 5 notes');

    const { finger: first, from } = at(notes, 0);
    const hand = Math.sign(first);
    let [across, weight] = [0, 0];

    for (const { finger, pitch } of notes) {
        const firm = finger === hand ? THUMB_FIRM : 1;
        across += (read_key(pitch) + (finger - hand * 3) * KEY_STEP) * firm;
        weight += firm;
    }

    assert(weight > 0, 'the sum of the weights is not positive');
    across /= weight;

    return {
        across,
        force: Math.max(...notes.map(({ force }) => force)),
        from,
        keys: Array.from({ length: FINGERS }, (_, finger): Key => {
            const note = notes.find((other) => other.finger === hand * (finger + 1));

            return note
                ? {
                    high: at(PLACES, note.pitch % PITCHES) % 1 > 0 ? SHARP_HIGH : 0,
                    late: note.from - from,
                    pressed: true,
                    x: read_key(note.pitch),
                }
                : { high: 0, late: 0, pressed: false, x: across - hand * (finger - 2) * KEY_STEP };
        }),
        long: Math.max(...notes.map(({ long }) => long)),
    };
}
