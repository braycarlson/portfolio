import { describe, expect, test } from 'bun:test';
import { at } from '@/philosophy/engine/vector';
import {
    FINGERS,
    HAND,
    KEYS,
    PIECES,
    read_finger,
    read_place,
} from '../scenes/power-of-ten/playing';
import { find_jump, FRAME, list_frames } from './chance';

const HANDS = Object.freeze([0, HAND] as const);
const STEPS_LEFT = Object.freeze([2, 1, 1, 1]);
const STEPS_RIGHT = Object.freeze([1, 1, 1, 1]);
const NAMES = Object.freeze(['counting', 'stiff', 'flowing'] as const);

describe.each(NAMES.map((name, index) => [name, at(PIECES, index)] as const))(
    'the %s piece',
    (_, piece) => {
        const frames = list_frames(piece.long * 2);

        test('adjacent fingers are 1 to 2 keys apart', () => {
            for (const clock of frames) {
                const keys = Array.from({ length: FINGERS }, (__, finger) => (
                    read_finger(piece, finger, clock).key
                ));

                for (const first of HANDS) {
                    const most = first === 0 ? STEPS_RIGHT : STEPS_LEFT;

                    for (const [index, wide] of most.entries()) {
                        const apart = at(keys, first + index + 1) - at(keys, first + index);
                        expect(apart).toBeGreaterThan(1 - 1e-9);
                        expect(apart).toBeLessThan(wide + 1e-9);
                    }
                }

                expect(Math.min(...keys)).toBeGreaterThanOrEqual(0);
                expect(Math.max(...keys)).toBeLessThan(KEYS);
            }
        });

        test('the hands do not cross', () => {
            for (const clock of frames) {
                const [right, left] = [HAND - 1, HAND].map((thumb) => (
                    read_place(piece, thumb, clock)
                ));

                expect((left ?? 0) - (right ?? 0)).toBeGreaterThan(1);
            }
        });

        test('no key is pressed and no string vibrates before the piece starts', () => {
            for (const clock of [-0.5, -0.3, -0.12]) {
                for (let finger = 0; finger < FINGERS; finger += 1) {
                    const { down, ring } = read_finger(piece, finger, clock);

                    expect(down).toBe(0);
                    expect(ring).toBe(0);
                }
            }
        });

        test('a finger is at the middle of its key from the strike to the release', () => {
            for (const { finger, from, to } of piece.presses) {
                const keys = [from - 0.06, from + 0.03, to].map((clock) => (
                    read_finger(piece, finger, clock + piece.long).key
                ));

                expect(read_finger(piece, finger, from + 0.03).down).toBe(1);

                for (const key of keys) expect(key).toBeCloseTo(Math.round(at(keys, 1)), 6);
            }
        });

        test('the hands and fingers move without jumps', () => {
            const jump = find_jump(piece.long * 2, (clock) => (
                Array.from({ length: FINGERS }, (__, finger) => {
                    const { down, raised } = read_finger(piece, finger, clock);

                    return [down, raised, read_place(piece, finger, clock) / 4];
                }).flat()
            ));

            expect(jump).toBeLessThan(0.4);
        });

        test('the vibration of a string is strongest directly after the strike', () => {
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
