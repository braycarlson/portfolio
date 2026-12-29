import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';

export const LIDS = Object.freeze(['open', 'half', 'shut'] as const);
export const MOUTHS = Object.freeze(['calm', 'smile', 'small', 'open', 'round'] as const);

const BEAT = 0.11;
const BLINKS_EVERY = 3.7;
const GLIDE = 0.045;
const LETTER = 0.019;
const LETTERS_MAX = 600;
const LIDS_HALF = 0.05;
const LIDS_SHUT = 0.09;
const LIDS_TIME = LIDS_HALF * 2 + LIDS_SHUT;

const JAWS: Readonly<Record<Mouth, number>> = Object.freeze({
    calm: 0,
    open: 2,
    round: 2,
    small: 1,
    smile: 0,
});

const PAUSES: Readonly<Record<string, number>> = Object.freeze({
    '!': 0.34,
    ',': 0.15,
    '.': 0.34,
    ':': 0.26,
    ';': 0.2,
    '?': 0.34,
});

const VOWELS: Readonly<Record<string, Mouth>> = Object.freeze({
    a: 'open',
    e: 'small',
    i: 'small',
    o: 'round',
    u: 'round',
    y: 'small',
});

export type Lids = (typeof LIDS)[number];
export type Mouth = (typeof MOUTHS)[number];

export interface Speech {
    readonly end: number;
    readonly mouths: readonly Mouth[];
    readonly times: readonly number[];
}

export function count_letters({ times }: Speech, clock: number): number {
    assert(times.length > 0, 'the list of letter times is empty');
    assert(Number.isFinite(clock), 'the speech time is not finite');

    const next = times.findIndex((time) => time > clock);

    return next < 0 ? times.length : next;
}

export function find_lids(time: number): Lids {
    assert(Number.isFinite(time), 'the time is not finite');
    assert(time >= 0, 'the time is negative');

    const turn = Math.floor(time / BLINKS_EVERY);
    const starts = turn * BLINKS_EVERY + create_random(turn)() * (BLINKS_EVERY - LIDS_TIME);
    const passed = time - starts;

    if (passed < 0) return 'open';
    if (passed < LIDS_HALF) return 'half';
    if (passed < LIDS_HALF + LIDS_SHUT) return 'shut';
    return passed < LIDS_TIME ? 'half' : 'open';
}

export function find_mouth({ end, mouths }: Speech, clock: number): Mouth {
    assert(end > 0, 'the duration of the speech is not positive');
    assert(mouths.length > 0, 'the list of mouth shapes is empty');
    assert(Number.isFinite(clock), 'the speech time is not finite');

    if (clock < 0) return 'smile';
    if (clock >= end) return 'smile';

    const beat = Math.min(mouths.length - 1, Math.floor(clock / BEAT));
    const now = at(mouths, beat);

    if (clock - beat * BEAT >= GLIDE) return now;
    return is_far(mouths[beat - 1] ?? 'calm', now) ? 'small' : now;
}

function find_shape(letters: string): Mouth {
    assert(letters.length <= LETTERS_MAX, 'the number of letters exceeds the maximum');

    const vowel = letters.toLowerCase().split('').find((letter) => letter in VOWELS) ?? '';

    return VOWELS[vowel] ?? 'calm';
}

function is_far(before: Mouth, now: Mouth): boolean {
    assert(before in JAWS, 'the previous mouth shape is unknown');
    assert(now in JAWS, 'the current mouth shape is unknown');

    return Math.abs(JAWS[now] - JAWS[before]) > 1;
}

export function plan_speech(words: string): Speech {
    assert(words.length > 0, 'the text of the speech is empty');
    assert(words.length <= LETTERS_MAX, 'the number of letters exceeds the maximum');

    const times = time_letters(words);
    const beats = split_beats(words, times);
    const mouths: Mouth[] = [];

    for (const letters of beats) {
        const shape = find_shape(letters);
        mouths.push(shape === mouths[mouths.length - 1] ? 'calm' : shape);
    }

    return Object.freeze({ end: beats.length * BEAT, mouths, times });
}

export function share_letters(lines: readonly string[], letters: number): readonly number[] {
    assert(lines.length > 0, 'the list of lines is empty');
    assert(letters >= 0, 'the number of letters is negative');

    let left = letters;

    return lines.map(({ length }) => {
        const said = Math.min(length, Math.max(0, left));
        left -= length;

        return said;
    });
}

function split_beats(words: string, times: readonly number[]): readonly string[] {
    assert(words.length === times.length, 'the numbers of letters and times differ');

    const count = Math.floor(at(times, times.length - 1) / BEAT) + 1;
    assert(count > 0, 'the number of beats is not positive');

    const beats = Array.from({ length: count }, () => '');

    for (const [index, time] of times.entries()) {
        beats[Math.floor(time / BEAT)] += at(words, index);
    }

    return beats;
}

function time_letters(words: string): readonly number[] {
    assert(words.length > 0, 'the text of the speech is empty');

    const times: number[] = [];
    let clock = 0;

    for (let index = 0; index < words.length; index += 1) {
        times.push(clock);
        const rest = words[index + 1] === ' ' ? PAUSES[at(words, index)] : 0;
        clock += LETTER + (rest ?? 0);
    }

    assert(times.length === words.length, 'the numbers of letters and times differ');

    return times;
}
