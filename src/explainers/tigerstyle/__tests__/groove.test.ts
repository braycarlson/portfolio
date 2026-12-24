import { describe, expect, test } from 'bun:test';
import { mix } from '@/explainers/engine/easing';
import { create_random } from '@/explainers/engine/random';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PLACES, read_late, read_reach, read_struck, TUNES } from '../band/groove';

const NAMES = Object.freeze(['count', 'fetch', 'play'] as const);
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
