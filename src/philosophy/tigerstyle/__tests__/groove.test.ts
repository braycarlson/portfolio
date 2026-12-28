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
    assert(Number.isInteger(seed), 'the seed is not a whole number');
    assert(long > 0, 'the music lasts');

    const random = create_random(seed);

    return Array.from({ length: TRIES }, () => mix(0, long * 0.9999, random()));
}

describe.each(NAMES.map((name, index) => [name, at(TUNES, index)] as const))(
    'the tune called %s',
    (_, tune) => {
        const { beats, hats, kick, left, right } = tune;

        test('has every hit in order and inside its bars', () => {
            for (const hits of [left, right]) {
                const times = hits.map(({ beat }) => beat);
                const sorted = [...times].sort((one, other) => one - other);

                expect(times).toEqual(sorted);
                expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
                expect(Math.max(...times)).toBeLessThan(beats);
            }
        });

        test('leaves each hand time to get to the next drum', () => {
            for (const hits of [left, right]) {
                for (const [index, { beat }] of hits.entries()) {
                    const next = at(hits, (index + 1) % hits.length).beat;

                    expect((next - beat + beats) % beats).toBeGreaterThan(0.3);
                }
            }
        });

        test('never sends both sticks to one drum at once', () => {
            const clashes = left.filter(({ beat, place }) => place !== 'click' && right.some(
                (other) => other.place === place && Math.abs(other.beat - beat) < 0.2,
            ));

            expect(clashes).toEqual([]);
        });

        test('knows how long ago a drum was hit', () => {
            for (const hits of [hats, kick, ...PLACES.map((place) => read_struck(tune, place))]) {
                for (const beat of list_beats(91, beats)) {
                    const earlier = [...hits, ...hits.map((hit) => hit - beats)]
                        .filter((hit) => hit <= beat);
                    const latest = earlier.length > 0 ? Math.max(...earlier) : beat - beats;

                    expect(read_late(hits, beat, beats)).toBeCloseTo(beat - latest, 9);
                }
            }
        });

        test('knows how soon a drum is hit', () => {
            for (const hits of [hats, kick, ...PLACES.map((place) => read_struck(tune, place))]) {
                for (const beat of list_beats(93, beats)) {
                    const later = [...hits, ...hits.map((hit) => hit + beats)]
                        .filter((hit) => hit >= beat);
                    const next = later.length > 0 ? Math.min(...later) : beat + beats;

                    expect(read_soon(hits, beat, beats)).toBeCloseTo(next - beat, 9);
                }
            }
        });

        test('has a foot down on every hit of a pedal and on its way before', () => {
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

        test('has the two cymbals shut on every hit of the left foot', () => {
            for (const hit of hats) {
                expect(read_open(tune, hit)).toBe(0);
                expect(read_open(tune, (hit - 0.02 + beats) % beats)).toBeLessThan(0.2);
                expect(read_open(tune, (hit - 0.3 + beats) % beats)).toBeGreaterThan(0.9);
            }
        });

        test('has the drummer nod along in whole bars that hold every hit', () => {
            const hits = [...hats, ...kick, ...[...left, ...right].map(({ beat }) => beat)];

            expect(tune.nods % 4).toBe(0);
            expect(tune.nods).toBeLessThanOrEqual(beats);
            expect(Math.max(...hits)).toBeLessThan(tune.nods);
        });

        test('moves a hand from the last hit to the very next one', () => {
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

        test('counts every hit exactly once', () => {
            const struck = PLACES.flatMap((place) => read_struck(tune, place));

            expect(struck).toHaveLength(left.length + right.length);
        });
    },
);

describe('a cymbal that is struck', () => {
    const [every, frame, long] = [[0.02, 1, 1.67, 2, 3, 3.67], 1 / 120, 14.8];
    const step = frame / BEAT;

    test('swings on through every stroke without a jump', () => {
        let before = read_rock(every, 0, long);

        for (let beat = step; beat < long * 2; beat += step) {
            const rock = read_rock(every, beat % long, long);

            expect(Math.abs(rock - before)).toBeLessThan(0.3);
            before = rock;
        }
    });

    test('moves like a weight on a spring that is pushed once by every stroke', () => {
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

    test('comes to rest when nobody strikes it', () => {
        expect(Math.abs(read_rock(every, 14, long))).toBeLessThan(0.001);
    });
});
