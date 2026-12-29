import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { load_scene } from '../scenes';
import { create_library } from './fakes';
import { read_fixed } from './joints';
import { play_run } from './stage';
import type { Cast } from '../engine/cast';
import type { Picture, Scene } from '../engine/scene';
import type { Shot } from '../engine/view';

const CLICKS = 10;
const FRAME = 1 / 12;
const GLOWS_MOST = 8;
const LONG = 60_000;
const RARE = 10;
const REST = 0.01;
const REST_ANGLE = 1;
const SMOKES_MOST = 2;

interface Seen {
    apart: number;
    broken: number;
    frames: number;
    glows: number;
    smokes: number;
}

function count_paint(scene: Scene): number {
    assert(scene.stills.length > 0, 'the scene has no steps');

    let most = 0;
    play_run(scene, { frame: FRAME, seconds: 2, started: 0, step: 0 }, ({ casts, inks }) => {
        const painted = inks.reduce((sum, ink) => sum + ink.painted.length, 0);
        most = Math.max(most, casts.length + painted);
    });

    return most;
}

function find_apart(cast: Cast): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');

    let apart = 0;

    for (const { names, parents, prefix, rest } of cast.layout.rigs ?? []) {
        for (const [index, name] of names.entries()) {
            const parent = at(parents, index);

            if (parent < 0) continue;

            const joint: Vector = at(rest, index);
            const [own, held] = [name, at(names, parent)].map((bone) => (
                read_fixed(cast, prefix + bone, joint)
            ));
            apart = Math.max(apart, distance(own ?? joint, held ?? joint));
        }
    }

    return apart;
}

function play_shot(scene: Scene, seconds: number, started: number): Shot {
    assert(scene.stills.length > 0, 'the scene has no steps');
    assert(seconds > 0, 'the number of seconds is not positive');
    assert(started >= 0, 'the scene time is negative');

    const shots: Shot[] = [];
    play_run(scene, { frame: FRAME, seconds, started, step: 0 }, (picture) => {
        shots.push(picture.shot);
    });

    return at(shots, shots.length - 1);
}

function watch(seen: Seen, { casts, glows, shot, smokes }: Picture): void {
    assert(seen.frames >= 0, 'the number of frames is negative');
    assert(casts.length > 0, 'the list of casts is empty');
    assert(glows.every(({ size }) => size > 0), 'the size of a glow is not positive');
    assert(shot.angle > 0, 'the view angle is not positive');

    assert(
        smokes.every((smoke) => (smoke?.breath ?? 0) >= 0),
        'the breath of a smoke source is negative',
    );

    seen.frames += 1;
    seen.glows = Math.max(seen.glows, glows.length);
    seen.smokes = Math.max(seen.smokes, smokes.length);

    if (![...shot.eye, ...shot.goal, shot.angle].every(Number.isFinite)) seen.broken += 1;

    if (seen.frames % RARE > 0) return;

    for (const cast of casts) {
        if (!cast.poses.every(Number.isFinite)) seen.broken += 1;

        seen.apart = Math.max(seen.apart, find_apart(cast));
    }
}

afterAll(() => { mock.restore(); });

describe.each(PAGES.map(({ id, steps }) => [id, steps.length] as const))('%s', (id, steps) => {
    test('has the same number of casts and painted points when it is loaded again', async () => {
        const library = create_library();
        const once = count_paint(await load_scene(id, library));
        await load_scene(id, library);
        const again = count_paint(await load_scene(id, library));

        expect(once).toBeGreaterThan(0);
        expect(again).toBe(once);
    });

    test('the camera is at rest at the time of the first still picture', async () => {
        const scene = await load_scene(id, create_library());
        const seconds = at(scene.stills, 0);
        const still = play_shot(scene, seconds, 0);
        const later = play_shot(scene, 1, seconds);
        const far = distance(still.eye, still.goal);

        expect(distance(still.eye, later.eye) / far).toBeLessThan(REST);
        expect(distance(still.goal, later.goal) / far).toBeLessThan(REST);
        expect(Math.abs(still.angle - later.angle)).toBeLessThan(REST_ANGLE);
    }, LONG);

    test('has finite values and connected joints on all steps in any order', async () => {
        const scene = await load_scene(id, create_library());
        const random = create_random(101 + steps + id.length);
        const seen: Seen = { apart: 0, broken: 0, frames: 0, glows: 0, smokes: 0 };
        let started = 0;

        for (let step = 0; step < steps; step += 1) {
            started = play_run(scene, { frame: FRAME, seconds: 6, started, step }, (picture) => {
                watch(seen, picture);
            });
        }

        for (let click = 0; click < CLICKS; click += 1) {
            const step = Math.min(steps - 1, Math.floor(random() * steps));
            const seconds = mix(0.15, 2.5, random() ** 2);
            started = play_run(scene, { frame: FRAME, seconds, started, step }, (picture) => {
                watch(seen, picture);
            });
        }

        expect(scene.stills).toHaveLength(steps);
        expect(seen.broken).toBe(0);
        expect(seen.apart).toBeLessThan(0.02);
        expect(seen.glows).toBeLessThanOrEqual(GLOWS_MOST);
        expect(seen.smokes).toBeLessThanOrEqual(SMOKES_MOST);
    }, LONG);
});
