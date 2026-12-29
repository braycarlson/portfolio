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
    assert(run.frame > 0, 'the frame time is not positive');
    assert(run.seconds > run.frame, 'the run is not longer than one frame');
    assert(run.step < scene.stills.length, 'the step index is out of range');
    assert(typeof watch === 'function', 'the watch callback is not a function');

    const { frame, seconds, since: before = 0, step } = run;
    const frames = Math.floor(seconds / frame);
    let { started } = run;

    for (let index = 1; index <= frames; index += 1) {
        const since = before + index * frame;
        started += frame;
        const now = { aspect: ASPECT, lean: [0, 0], since, spent: frame, started, step } as const;
        watch(scene.play(now), since);
    }

    assert(started > run.started, 'the scene time did not increase');

    return started;
}

export function read_cast({ casts }: Picture, index: number): Cast {
    assert(casts.length > 0, 'the list of casts is empty');
    assert(index >= 0, 'the cast index is negative');

    return at(casts, index);
}

export function skip(): void {
    return;
}
