import { describe, expect, test } from 'bun:test';
import { choose_camera, pan } from '../engine/direct';
import type { Camera } from '../engine/view';

const FRAME = 1 / 60;
const NARROW = Object.freeze<Camera>({ focus: [40, -20, 0], tall: 860 });
const PHONE = 0.46;
const THERE = Object.freeze<Camera>({ focus: [240, -20, 0], tall: 900 });
const WIDE = Object.freeze<Camera>({ focus: [0, 0, 0], tall: 450 });
const WIDTH_LEAST = 640;

test('a wide picture shows the whole stage beside the words', () => {
    for (let aspect = 1.05; aspect < 3; aspect += 0.05) {
        for (let left = 0; left < 0.6; left += 0.05) {
            const now = { aspect, before: 0, clock: 0, left, step: 0, time: 0 };
            const { tall } = choose_camera(now, WIDE, NARROW);
            expect(tall * aspect * (1 - left)).toBeGreaterThan(WIDTH_LEAST - 1e-6);
            expect(tall).toBeGreaterThanOrEqual(WIDE.tall);
        }
    }
});

test('an upright picture has a camera of its own', () => {
    const now = { aspect: PHONE, before: 0, clock: 0, left: 0, step: 0, time: 0 };
    expect(choose_camera(now, WIDE, NARROW)).toEqual({ ...NARROW });
});

test('an upright picture is as wide as on a phone, whatever its shape', () => {
    for (let aspect = 0.45; aspect <= 1; aspect += 0.01) {
        const now = { aspect, before: 0, clock: 0, left: 0, step: 0, time: 0 };
        const { focus, tall } = choose_camera(now, WIDE, NARROW);
        expect(tall * aspect).toBeCloseTo(NARROW.tall * PHONE);
        expect(focus[1] / tall).toBeCloseTo(NARROW.focus[1] / NARROW.tall);
    }
});

test('a very long window does not show what lies above the scene', () => {
    const now = { aspect: 0.2, before: 0, clock: 0, left: 0, step: 0, time: 0 };
    expect(choose_camera(now, WIDE, NARROW).tall).toBeLessThan(NARROW.tall * 1.05);
});

describe('a camera that goes along', () => {
    const move = pan(NARROW, THERE, [2, 6]);

    test('is at the one place, then at the other, then back', () => {
        for (const clock of [0, 1, 2]) expect(move(clock).focus[0]).toBe(NARROW.focus[0]);
        for (const clock of [3.6, 5, 6]) expect(move(clock).focus[0]).toBeCloseTo(THERE.focus[0]);
        for (const clock of [7.6, 9, 60]) expect(move(clock).focus[0]).toBeCloseTo(NARROW.focus[0]);
        expect(move(5).tall).toBeCloseTo(THERE.tall);
    });

    test('never jumps', () => {
        for (let clock = 0; clock < 9; clock += FRAME) {
            const moved = move(clock + FRAME).focus[0] - move(clock).focus[0];
            expect(Math.abs(moved)).toBeLessThan(4);
        }
    });

    test('cannot turn back before it has arrived', () => {
        expect(() => pan(NARROW, THERE, [2, 3])).toThrow('too soon');
    });
});
