import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { add, at, distance, scale, type Pair, type Vector } from '@/philosophy/engine/vector';
import { Camera, type CameraPlan } from '../engine/camera';
import { create_view, read_rays, type Shot, type View } from '../engine/view';
import { create_spots } from './chance';

const NEAR = Object.freeze({
    angle: 26,
    eye: Object.freeze([2, 14, 30] as const),
    goal: Object.freeze([1, 9, 0] as const),
    shift: Object.freeze([0.3, -0.1] as const),
});
const WIDE = Object.freeze({
    angle: 34,
    eye: Object.freeze([-6, 20, 55] as const),
    goal: Object.freeze([4, 12, -3] as const),
    shift: Object.freeze([0, 0.2] as const),
});
const PLAN: CameraPlan = Object.freeze({
    close: Object.freeze({ ...NEAR, angle: 12 }),
    narrow: Object.freeze([{ ...NEAR, angle: 48 }, { ...WIDE, angle: 52 }]),
    opening: Object.freeze([2, 4] as const),
    shots: Object.freeze([NEAR, WIDE]),
    sway: 1,
});
const SCREEN = create_spots(31, 200, 0.95);

function project({ matrix }: View, [x, y, z]: Vector): Vector {
    assert(matrix.length === 16, 'the view matrix does not have 16 elements');
    assert(Number.isFinite(x + y + z), 'the position is not finite');

    const [across, up, deep, far] = [0, 1, 2, 3].map((row) => (
        at(matrix, row) * x + at(matrix, row + 4) * y + at(matrix, row + 8) * z
            + at(matrix, row + 12)
    )) as [number, number, number, number];

    return [across / far, up / far, deep / far];
}

function read_across({ angle }: Shot, aspect: number): number {
    assert(angle > 0, 'the angle of the shot is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');

    return Math.tan(angle * Math.PI / 360) * aspect;
}

function watch(step: number, aspect: number, seconds: number, frame: number): Shot {
    assert(step < PLAN.shots.length, 'the step index is out of range');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(seconds > 0, 'the number of seconds is not positive');
    assert(frame > 0, 'the frame time is not positive');

    const camera = new Camera(PLAN);
    const lean: Pair = [0, 0];
    let shot = at(PLAN.shots, 0);
    let since = 0;

    for (let count = Math.round(seconds / frame); count > 0; count -= 1) {
        since += frame;
        shot = camera.advance({ aspect, lean, since, spent: frame, started: since, step });
    }

    return shot;
}

describe('the matrix of a view', () => {
    test('projects a point on the ray of a pixel to that pixel', () => {
        const view = create_view(WIDE, 1.6);
        const { u_ahead, u_eye, u_lens, u_right, u_up } = read_rays(view) as Record<string, Vector>;

        for (const [x, y, deep] of SCREEN) {
            const [wide, tall, aside, above] = (
                [...u_lens ?? []] as [number, number, number, number]
            );

            const across = scale(u_right ?? [0, 0, 0], (x - aside) * wide);
            const up = scale(u_up ?? [0, 0, 0], (y - above) * tall);
            const way = add(u_ahead ?? [0, 0, 0], add(across, up));
            const place = add(u_eye ?? [0, 0, 0], scale(way, mix(5, 400, Math.abs(deep))));
            const [left, high] = project(view, place);

            expect(left).toBeCloseTo(x, 4);
            expect(high).toBeCloseTo(y, 4);
        }
    });

    test('projects the goal to the shift of the shot', () => {
        const [left, high, deep] = project(create_view(NEAR, 1.778), NEAR.goal);

        expect(left).toBeCloseTo(NEAR.shift[0], 4);
        expect(high).toBeCloseTo(NEAR.shift[1], 4);
        expect(Math.abs(deep)).toBeLessThan(1);
    });
});

describe('Camera', () => {
    test.each([0, 1])('reaches the shot of step %d after 30 seconds', (step) => {
        const [shot, wanted] = [watch(step, 1.778, 30, 1 / 60), at(PLAN.shots, step)];

        expect(shot.angle).toBeCloseTo(wanted.angle, 2);
        expect(distance(shot.goal, wanted.goal)).toBeLessThan(0.01);
        expect(distance(shot.eye, wanted.eye)).toBeLessThan(1);
    });

    test.each([1.6, 1.4, 1.1])('shows the same width at an aspect ratio of %d', (aspect) => {
        const wide = read_across(watch(1, 1.778, 30, 1 / 60), 1.778);

        expect(read_across(watch(1, aspect, 30, 1 / 60), aspect)).toBeCloseTo(wide, 3);
    });

    test('uses the narrow shot for portrait aspect ratios', () => {
        const wanted = at(PLAN.narrow, 1);

        expect(watch(1, 0.75, 30, 1 / 60).angle).toBeCloseTo(wanted.angle, 2);
        expect(read_across(watch(1, 0.46, 30, 1 / 60), 0.46)).toBeCloseTo(
            read_across(wanted, 0.75),
            3,
        );
    });

    test('the position after 1 second does not depend on the frame rate', () => {
        const [slow, fast] = [watch(1, 1.778, 1, 1 / 30), watch(1, 1.778, 1, 1 / 240)];

        expect(distance(slow.eye, fast.eye)).toBeLessThan(0.05);
        expect(distance(slow.goal, fast.goal)).toBeLessThan(0.001);
    });
});
