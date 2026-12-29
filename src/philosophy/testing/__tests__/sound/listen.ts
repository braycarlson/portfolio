import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Now, Scene } from '../../engine/watch';
import { Observer } from '../../sound/observer';
import type { FlowName, Strike, StrikeName } from '../../sound/strikes';
import { SCENES } from '../all';

const ASPECT = 16 / 9;
const LONGEST = 20;
const WAITS = 0.5;

export interface Listened {
    readonly flows: ReadonlyMap<FlowName, readonly number[]>;
    readonly strikes: readonly Timed[];
}

export interface Timed extends Strike {
    readonly clock: number;
}

function find_end(id: string, step: number): number {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');

    const end = Math.min(at(find_scene(id).lasts, step), LONGEST);
    assert(end > WAITS, 'the step is not longer than 0.5 seconds');

    return end;
}

export function find_scene(id: string): Scene {
    assert(id.length > 0, 'the page id is empty');

    const scene = SCENES[id];
    assert(scene !== undefined, `the scene ${id} does not exist`);

    return scene;
}

function find_start(id: string, step: number): number {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');

    const earlier = Array.from({ length: step }, (_, index) => find_end(id, index));

    return earlier.reduce((sum, long) => sum + long, 0);
}

export function find_times({ strikes }: Listened, name: StrikeName): readonly number[] {
    assert(strikes.every(({ level }) => level > 0), 'the level of a strike is not positive');
    assert(name.length > 0, 'the sound name is empty');

    const times = strikes.filter((strike) => strike.name === name).map(({ clock }) => clock);
    assert(times.every((time) => time >= 0), 'the time of a strike is negative');

    return times;
}

export function list_moments(
    id: string,
    step: number,
    rate: number,
    longest = LONGEST,
): readonly Now[] {
    assert(id.length > 0, 'the page id is empty');
    assert(rate > 0, 'the frame rate is not positive');
    assert(step >= 0, 'the step index is negative');
    assert(longest > 0, 'the maximum duration is not positive');

    const before = Math.max(0, step - 1);
    const long = Math.min(at(find_scene(id).lasts, step), longest);
    const starts = find_start(id, step);

    return Array.from({ length: Math.ceil(long * rate) }, (_, frame) => {
        const clock = frame / rate;

        return { aspect: ASPECT, before, clock, left: 0, step, time: starts + clock };
    });
}

export function listen(id: string, step: number, rate: number): Listened {
    assert(id.length > 0, 'the page id is empty');
    assert(rate > 0, 'the frame rate is not positive');
    assert(step >= 0, 'the step index is negative');

    const flows = new Map<FlowName, number[]>();
    const observer = new Observer();
    const scene = find_scene(id);
    const strikes: Timed[] = [];

    for (const now of list_waits(id, step, rate)) observer.follow(scene.read(now), now);

    for (const now of list_moments(id, step, rate)) {
        const heard = observer.follow(scene.read(now), now);
        strikes.push(...heard.strikes.map((one) => ({ ...one, clock: now.clock })));

        for (const { level, name } of heard.flows) {
            flows.set(name, [...flows.get(name) ?? [], level]);
        }
    }

    return { flows, strikes };
}

function list_waits(id: string, step: number, rate: number): readonly Now[] {
    assert(id.length > 0, 'the page id is empty');
    assert(rate > 0, 'the frame rate is not positive');
    assert(step >= 0, 'the step index is negative');

    if (step === 0) return [];

    const before = Math.max(0, step - 2);
    const from = find_end(id, step - 1) - WAITS;
    const starts = find_start(id, step - 1);

    return Array.from({ length: Math.ceil(WAITS * rate) }, (_, frame) => {
        const clock = from + frame / rate;

        return { aspect: ASPECT, before, clock, left: 0, step: step - 1, time: starts + clock };
    });
}
