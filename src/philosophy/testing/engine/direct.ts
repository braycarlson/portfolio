import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { AreaName, Mood, Sprite, Water } from './moment';
import { compose, type Part } from './parts';
import { PITCH, type Camera } from './view';
import type { Now, Scene } from './watch';

const LEAST = 640;
const MOVE_SECONDS = 1.6;
const PHONE = 0.46;
const STRETCH = 1.03;

export type Pan = (clock: number) => Camera;

export interface Plan {
    readonly always?: (now: Now) => readonly Part[];
    readonly area: AreaName;
    readonly camera: Camera;
    readonly camera_narrow: Camera;
    readonly lane?: number;
    readonly mood: Mood;
    readonly set: readonly Sprite[];
    readonly sharp?: number;
    readonly steps: readonly Step[];
    readonly water?: Water;
    readonly way?: (now: Now) => number;
}

export interface Step {
    readonly camera?: Camera;
    readonly camera_narrow?: Camera | Pan;
    readonly lasts?: number;
    readonly mood?: (now: Now) => Mood;
    readonly show: (now: Now) => readonly Part[];
    readonly still: number;
}

export function choose_camera({ aspect, left }: Now, wide: Camera, narrow: Camera): Camera {
    assert(aspect > 0, 'the picture has no width');
    assert(left < 1, 'the words cover everything');
    assert(wide.tall > 0, 'the wide picture has no height');
    assert(narrow.tall > 0, 'the narrow picture has no height');

    if (aspect <= 1) {
        const share = Math.min(PHONE / aspect, STRETCH);
        const [x, y, z] = narrow.focus;

        return { ...narrow, focus: [x, y * share, z], tall: narrow.tall * share };
    }

    return { ...wide, tall: Math.max(wide.tall, (wide.wide ?? LEAST) / (aspect * (1 - left))) };
}

export function direct(plan: Plan): Scene {
    assert(plan.steps.length > 0, 'a scene has at least one step');
    assert(plan.set.length > 0, 'the scene has no place');

    const { always, area, lane = 0, mood, set, sharp, steps, water, way } = plan;

    return Object.freeze({
        area,
        lasts: steps.map(({ lasts = Infinity }) => lasts),

        read(now: Now) {
            assert(now.aspect > 0, 'the picture has no width');
            assert(now.time >= now.clock, 'the step is older than the scene');

            const step = at(steps, now.step);

            return compose({
                area,
                camera: find_camera(plan, now),
                lane,
                mood: step.mood?.(now) ?? mood,
                parts: [...always?.(now) ?? [], ...step.show(now)],
                set,
                time: now.time,
                ...sharp ? { sharp } : {},
                ...water ? { water } : {},
                ...way ? { way: way(now) } : {},
            });
        },

        stills: steps.map(({ still }) => still),
    });
}

export function pan(from: Camera, to: Camera, [there, back]: Pair): Pan {
    assert(from.tall > 0, 'the first picture has no height');
    assert(to.tall > 0, 'the second picture has no height');
    assert(back >= there + MOVE_SECONDS, 'the camera turns back too soon');

    return function move(clock) {
        assert(clock >= 0, 'the step has not begun');

        const share = smooth(there, there + MOVE_SECONDS, clock)
            - smooth(back, back + MOVE_SECONDS, clock);

        return mix_cameras(from, to, share);
    };
}

function find_camera({ camera, camera_narrow, steps }: Plan, now: Now): Camera {
    assert(camera.tall > 0, 'the picture has no height');
    assert(camera_narrow.tall > 0, 'the narrow picture has no height');
    assert(now.clock >= 0, 'the step has not begun');
    assert(now.before < steps.length, 'the scene has fewer steps');

    const [from, to] = [now.before, now.step].map((index) => {
        const step = at(steps, index);
        const clock = index === now.step ? now.clock : (step.lasts ?? 0) / 2;
        const narrow = step.camera_narrow ?? camera_narrow;
        const near = typeof narrow === 'function' ? narrow(clock) : narrow;

        return choose_camera(now, step.camera ?? camera, near);
    }) as [Camera, Camera];

    return now.before === now.step ? to : mix_cameras(from, to, smooth(0, MOVE_SECONDS, now.clock));
}

function mix_cameras(from: Camera, to: Camera, share: number): Camera {
    assert(from.tall > 0, 'the first picture has no height');
    assert(to.tall > 0, 'the second picture has no height');
    assert(share >= 0, 'the camera has not moved yet');

    const { focus: [x, y, z], pitch = PITCH, tall } = from;
    const [goal_x, goal_y, goal_z] = to.focus;

    return {
        focus: [mix(x, goal_x, share), mix(y, goal_y, share), mix(z, goal_z, share)],
        pitch: mix(pitch, to.pitch ?? PITCH, share),
        tall: mix(tall, to.tall, share),
    };
}
