import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { at, is_vector, type Pair, type Vector } from '@/philosophy/engine/vector';
import type { Now } from './scene';
import type { Shot } from './view';

const ASPECT_NARROW = 0.75;
const ASPECT_TURN = 1;
const ASPECT_WIDE = 1.778;
const BREATH_PACE = 0.21;
const RATE_OPENING = 6;
const RATE_STEP = 1.9;

export interface CameraPlan {
    readonly close: Shot;
    readonly narrow: readonly Shot[];
    readonly opening: Pair;
    readonly shots: readonly Shot[];
    readonly sway: number;
}

export interface Push {
    readonly angle: number;
    readonly eye: Vector;
    readonly stays: number;
}

const PUSH_STILL: Push = Object.freeze({
    angle: 0,
    eye: Object.freeze([0, 0, 0] as const),
    stays: 0,
});

export class Camera {
    private readonly plan: CameraPlan;
    private shot: Shot;
    private slim: Shot;

    constructor(plan: CameraPlan) {
        assert(plan.shots.length > 0, 'the camera plan has no shots');
        assert(plan.narrow.length === plan.shots.length, 'the number of narrow shots is incorrect');

        this.plan = plan;
        this.shot = plan.close;
        this.slim = at(plan.narrow, 0);
    }

    public advance(now: Now, push: Push = PUSH_STILL): Shot {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(is_vector(push.eye), 'the eye offset of the push is not a valid vector');
        assert(push.stays >= 0, 'the share of the previous shot is negative');

        const { close, narrow, opening, shots, sway } = this.plan;
        const before = Math.max(0, now.step - 1);
        const base = blend(at(shots, now.step), at(shots, before), push.stays);
        const slim = blend(at(narrow, now.step), at(narrow, before), push.stays);
        const opened = smooth(opening[0], opening[1], now.started);
        const from = now.step === 0 ? blend(close, base, opened) : base;
        const breath = Math.sin(now.started * BREATH_PACE);

        const goal: Shot = {
            ...from,
            angle: from.angle + push.angle,
            eye: [
                from.eye[0] + (now.lean[0] * 2.2 + breath * 0.9) * sway + push.eye[0],
                from.eye[1] + now.lean[1] * sway + push.eye[1],
                from.eye[2] + push.eye[2],
            ],
        };
        const rate = opened < 1 ? RATE_OPENING : RATE_STEP;
        const share = 1 - Math.exp(-now.spent * rate);
        this.shot = blend(this.shot, goal, share);
        this.slim = blend(this.slim, slim, share);

        return fit(this.shot, this.slim, now.aspect);
    }
}

export function blend(from: Shot, to: Shot, share: number): Shot {
    assert(from.angle > 0, 'the angle of the start shot is not positive');
    assert(to.angle > 0, 'the angle of the end shot is not positive');
    assert(share >= 0, 'the share is negative');

    return {
        angle: mix(from.angle, to.angle, share),
        eye: mix_vector(from.eye, to.eye, share),
        goal: mix_vector(from.goal, to.goal, share),
        shift: [
            mix(from.shift[0], to.shift[0], share),
            mix(from.shift[1], to.shift[1], share),
        ],
    };
}

export function is_slim(aspect: number): boolean {
    assert(aspect > 0, 'the aspect ratio is not positive');

    return aspect <= ASPECT_TURN;
}

function fit(shot: Shot, narrow: Shot, aspect: number): Shot {
    assert(shot.angle > 0, 'the angle of the shot is not positive');
    assert(narrow.angle > 0, 'the angle of the narrow shot is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');

    const slim = is_slim(aspect);
    const framed = slim ? narrow : shot;
    const least = slim ? ASPECT_NARROW : ASPECT_WIDE;
    const angle = widen(framed.angle, Math.max(1, least / aspect));

    return { ...framed, angle, eye: shot.eye };
}

function widen(angle: number, times: number): number {
    assert(angle > 0, 'the angle of the shot is not positive');
    assert(times >= 1, 'the widening factor is less than 1');

    const half = angle * Math.PI / 360;
    const wide = Math.atan(Math.tan(half) * times) * 360 / Math.PI;
    assert(wide < 180, 'the widened angle is not less than 180 degrees');

    return wide;
}
