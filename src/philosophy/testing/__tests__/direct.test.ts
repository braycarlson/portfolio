import { describe, expect, test } from 'bun:test';
import { choose_camera, pan } from '../engine/direct';
import type { Camera } from '../engine/view';

const FRAME = 1 / 60;
const NARROW = Object.freeze<Camera>({ focus: [40, -20, 0], tall: 860 });
const PHONE = 0.46;
const THERE = Object.freeze<Camera>({ focus: [240, -20, 0], tall: 900 });
const WIDE = Object.freeze<Camera>({ focus: [0, 0, 0], tall: 450 });
const WIDTH_LEAST = 640;

test('choose_camera shows at least 640 units beside the text in a wide picture', () => {
    for (let aspect = 1.05; aspect < 3; aspect += 0.05) {
        for (let left = 0; left < 0.6; left += 0.05) {
            const now = { aspect, before: 0, clock: 0, left, step: 0, time: 0 };
            const { tall } = choose_camera(now, WIDE, NARROW);
            expect(tall * aspect * (1 - left)).toBeGreaterThan(WIDTH_LEAST - 1e-6);
            expect(tall).toBeGreaterThanOrEqual(WIDE.tall);
        }
    }
});

test('choose_camera returns the narrow camera at the aspect ratio of a phone', () => {
    const now = { aspect: PHONE, before: 0, clock: 0, left: 0, step: 0, time: 0 };
    expect(choose_camera(now, WIDE, NARROW)).toEqual({ ...NARROW });
});

test('choose_camera shows the same width at all aspect ratios from 0.45 to 1', () => {
    for (let aspect = 0.45; aspect <= 1; aspect += 0.01) {
        const now = { aspect, before: 0, clock: 0, left: 0, step: 0, time: 0 };
        const { focus, tall } = choose_camera(now, WIDE, NARROW);
        expect(tall * aspect).toBeCloseTo(NARROW.tall * PHONE);
        expect(focus[1] / tall).toBeCloseTo(NARROW.focus[1] / NARROW.tall);
    }
});

test('choose_camera limits the view height at a very small aspect ratio', () => {
    const now = { aspect: 0.2, before: 0, clock: 0, left: 0, step: 0, time: 0 };
    expect(choose_camera(now, WIDE, NARROW).tall).toBeLessThan(NARROW.tall * 1.05);
});

describe('pan', () => {
    const move = pan(NARROW, THERE, [2, 6]);

    test('moves the camera from the first position to the second and back', () => {
        for (const clock of [0, 1, 2]) expect(move(clock).focus[0]).toBe(NARROW.focus[0]);
        for (const clock of [3.6, 5, 6]) expect(move(clock).focus[0]).toBeCloseTo(THERE.focus[0]);
        for (const clock of [7.6, 9, 60]) expect(move(clock).focus[0]).toBeCloseTo(NARROW.focus[0]);
        expect(move(5).tall).toBeCloseTo(THERE.tall);
    });

    test('moves the camera less than 4 units per frame', () => {
        for (let clock = 0; clock < 9; clock += FRAME) {
            const moved = move(clock + FRAME).focus[0] - move(clock).focus[0];
            expect(Math.abs(moved)).toBeLessThan(4);
        }
    });

    test('throws if the movement back starts before the first movement ends', () => {
        expect(() => pan(NARROW, THERE, [2, 3])).toThrow('before the first move ends');
    });
});
