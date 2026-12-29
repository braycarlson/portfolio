import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import {
    BEAT,
    PLACES,
    read_late,
    read_open,
    read_press,
    read_reach,
    read_rock,
    read_soon,
    read_struck,
    TUNES,
} from '../band/groove';

const NAMES = Object.freeze(['count', 'fetch', 'play', 'answer'] as const);
const TRIES = 400;

function list_beats(seed: number, long: number): readonly number[] {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(long > 0, 'the duration is not positive');

    const random = create_random(seed);

    return Array.from({ length: TRIES }, () => mix(0, long * 0.9999, random()));
}

describe.each(NAMES.map((name, index) => [name, at(TUNES, index)] as const))(
    'the tune %s',
    (_, tune) => {
        const { beats, hats, kick, left, right } = tune;

        test('the hits of each hand are sorted and within the length of the tune', () => {
            for (const hits of [left, right]) {
                const times = hits.map(({ beat }) => beat);
                const sorted = [...times].sort((one, other) => one - other);

                expect(times).toEqual(sorted);
                expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
                expect(Math.max(...times)).toBeLessThan(beats);
            }
        });

        test('the hits of one hand are more than 0.3 beats apart', () => {
            for (const hits of [left, right]) {
                for (const [index, { beat }] of hits.entries()) {
                    const next = at(hits, (index + 1) % hits.length).beat;

                    expect((next - beat + beats) % beats).toBeGreaterThan(0.3);
                }
            }
        });

        test('the two hands do not hit one drum within 0.2 beats', () => {
            const clashes = left.filter(({ beat, place }) => place !== 'click' && right.some(
                (other) => other.place === place && Math.abs(other.beat - beat) < 0.2,
            ));

            expect(clashes).toEqual([]);
        });

        test('read_late returns the beats since the last hit', () => {
            for (const hits of [hats, kick, ...PLACES.map((place) => read_struck(tune, place))]) {
                for (const beat of list_beats(91, beats)) {
                    const earlier = [...hits, ...hits.map((hit) => hit - beats)]
                        .filter((hit) => hit <= beat);
                    const latest = earlier.length > 0 ? Math.max(...earlier) : beat - beats;

                    expect(read_late(hits, beat, beats)).toBeCloseTo(beat - latest, 9);
                }
            }
        });

        test('read_soon returns the beats until the next hit', () => {
            for (const hits of [hats, kick, ...PLACES.map((place) => read_struck(tune, place))]) {
                for (const beat of list_beats(93, beats)) {
                    const later = [...hits, ...hits.map((hit) => hit + beats)]
                        .filter((hit) => hit >= beat);
                    const next = later.length > 0 ? Math.min(...later) : beat + beats;

                    expect(read_soon(hits, beat, beats)).toBeCloseTo(next - beat, 9);
                }
            }
        });

        test('read_press rises before each hit of a pedal and is 1 at the hit', () => {
            for (const hits of [hats, kick]) {
                for (const hit of hits) {
                    const [early, before, down] = [0.3, 0.02, 0].map((soon) => (
                        read_press(hits, (hit - soon + beats) % beats, beats)
                    ));

                    expect(down).toBe(1);
                    expect(before).toBeWithin(0.7, 1);
                    expect(early).toBeLessThan(0.3);
                }
            }
        });

        test('read_open returns 0 at each hit of the left foot', () => {
            for (const hit of hats) {
                expect(read_open(tune, hit)).toBe(0);
                expect(read_open(tune, (hit - 0.02 + beats) % beats)).toBeLessThan(0.2);
                expect(read_open(tune, (hit - 0.3 + beats) % beats)).toBeGreaterThan(0.9);
            }
        });

        test('the nods cover full bars and all hits of the tune', () => {
            const hits = [...hats, ...kick, ...[...left, ...right].map(({ beat }) => beat)];

            expect(tune.nods % 4).toBe(0);
            expect(tune.nods).toBeLessThanOrEqual(beats);
            expect(Math.max(...hits)).toBeLessThan(tune.nods);
        });

        test('read_reach returns the last hit, the next hit and the share between them', () => {
            for (const hits of [left, right]) {
                for (const beat of list_beats(92, beats)) {
                    const { from, gap, share, to } = read_reach(hits, beat, beats);
                    const late = (beat - from.beat + beats) % beats;
                    const between = hits.filter((hit) => {
                        const ahead = (hit.beat - from.beat + beats) % beats;

                        return ahead > 0 && ahead < gap;
                    });

                    expect(share).toBeGreaterThanOrEqual(0);
                    expect(share).toBeLessThan(1);
                    expect(share * gap).toBeCloseTo(late, 9);
                    expect((from.beat + gap) % beats).toBeCloseTo(to.beat, 9);
                    expect(between).toEqual([]);
                }
            }
        });

        test('read_struck returns each hit of the tune once', () => {
            const struck = PLACES.flatMap((place) => read_struck(tune, place));

            expect(struck).toHaveLength(left.length + right.length);
        });
    },
);

describe('read_rock', () => {
    const [every, frame, long] = [[0.02, 1, 1.67, 2, 3, 3.67], 1 / 120, 14.8];
    const step = frame / BEAT;

    test('changes by less than 0.3 between two frames', () => {
        let before = read_rock(every, 0, long);

        for (let beat = step; beat < long * 2; beat += step) {
            const rock = read_rock(every, beat % long, long);

            expect(Math.abs(rock - before)).toBeLessThan(0.3);
            before = rock;
        }
    });

    test('matches a damped oscillator with an impulse at each hit', () => {
        const [fade, pace, tiny] = [1.5, 12, 1 / 20_000];
        const stiff = pace ** 2 + fade ** 2;
        const strokes = every.map((hit) => Math.round(hit * BEAT / tiny));
        let [place, speed] = [0, 0];

        for (let index = 0; index < 80_000; index += 1) {
            if (strokes.includes(index)) speed += pace;

            if (index % 100 === 0) {
                const rock = read_rock(every, index * tiny / BEAT, 1000);
                expect(Math.abs(place - rock)).toBeLessThan(0.005);
            }

            speed += (-stiff * place - 2 * fade * speed) * tiny;
            place += speed * tiny;
        }
    });

    test('is almost 0 long after the last hit', () => {
        expect(Math.abs(read_rock(every, 14, long))).toBeLessThan(0.001);
    });
});
