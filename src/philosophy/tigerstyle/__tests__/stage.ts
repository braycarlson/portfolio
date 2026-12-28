import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Cast } from '../engine/cast';
import type { Picture, Scene } from '../engine/scene';

const ASPECT = 16 / 9;

export type Watch = (picture: Picture, since: number) => void;

export interface Run {
    readonly frame: number;
    readonly seconds: number;
    readonly since?: number;
    readonly started: number;
    readonly step: number;
}

export function play_run(scene: Scene, run: Run, watch: Watch): number {
    assert(run.frame > 0, 'a frame takes time');
    assert(run.seconds > run.frame, 'a run is longer than one frame');
    assert(run.step < scene.stills.length, 'the scene has no such step');
    assert(typeof watch === 'function', 'nobody is watching');

    const { frame, seconds, since: before = 0, step } = run;
    const frames = Math.floor(seconds / frame);
    let { started } = run;

    for (let index = 1; index <= frames; index += 1) {
        const since = before + index * frame;
        started += frame;
        const now = { aspect: ASPECT, lean: [0, 0], since, spent: frame, started, step } as const;
        watch(scene.play(now), since);
    }

    assert(started > run.started, 'time stood still');

    return started;
}

export function read_cast({ casts }: Picture, index: number): Cast {
    assert(casts.length > 0, 'nobody is on stage');
    assert(index >= 0, 'players are counted from the first one');

    return at(casts, index);
}

export function skip(): void {
    return;
}
