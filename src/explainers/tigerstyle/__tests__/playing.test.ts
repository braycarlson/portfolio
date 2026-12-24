import { describe, expect, test } from 'bun:test';
import { at } from '@/explainers/engine/vector';
import {
    FINGERS,
    HAND,
    KEYS,
    PIECES,
    read_finger,
    read_hand,
} from '../scenes/power-of-ten/playing';
import { find_jump, FRAME, list_frames } from './chance';

const HANDS = Object.freeze([0, HAND] as const);
const NAMES = Object.freeze(['counting', 'stiff', 'flowing'] as const);

describe.each(NAMES.map((name, index) => [name, at(PIECES, index)] as const))(
    'the %s piece',
    (_, piece) => {
        const frames = list_frames(piece.long * 2);

        test('is played with five fingers side by side', () => {
            for (const clock of frames) {
                const keys = Array.from({ length: FINGERS }, (__, finger) => (
                    read_finger(piece, finger, clock).key
                ));

                for (const first of HANDS) {
                    for (let finger = first + 1; finger < first + HAND; finger += 1) {
                        expect(at(keys, finger) - at(keys, finger - 1)).toBeCloseTo(1, 9);
                    }
                }

                expect(Math.min(...keys)).toBeGreaterThanOrEqual(0);
                expect(Math.max(...keys)).toBeLessThan(KEYS);
            }
        });

        test('never crosses the hands', () => {
            for (const clock of frames) {
                const [right, left] = HANDS.map((first) => read_hand(piece, first, clock));

                expect((left ?? 0) - (right ?? 0)).toBeGreaterThan(HAND);
            }
        });

        test('strikes the middle of a key and stays on it until it is let go', () => {
            for (const { finger, from, to } of piece.presses) {
                const keys = [from - 0.06, from + 0.03, to].map((clock) => (
                    read_finger(piece, finger, clock + piece.long).key
                ));

                expect(read_finger(piece, finger, from + 0.03).down).toBe(1);

                for (const key of keys) expect(key).toBeCloseTo(Math.round(at(keys, 1)), 6);
            }
        });

        test('never lets a hand or a finger jump', () => {
            const jump = find_jump(piece.long * 2, (clock) => (
                Array.from({ length: FINGERS }, (__, finger) => {
                    const { down, raised } = read_finger(piece, finger, clock);

                    return [down, raised, read_hand(piece, finger, clock) / 4];
                }).flat()
            ));

            expect(jump).toBeLessThan(0.4);
        });

        test('lets a key ring on until it fades', () => {
            for (const { finger, from, to } of piece.presses) {
                const [start, end] = [from + FRAME, Math.max(from + FRAME * 2, to - FRAME)];

                const [early, late] = [start, end].map((clock) => (
                    read_finger(piece, finger, clock)
                ));

                expect(early?.ring).toBeGreaterThan(0.9);
                expect(late?.rung).toBe(early?.rung ?? -1);
                expect(late?.ring).toBeLessThanOrEqual(early?.ring ?? 0);
            }
        });
    },
);
