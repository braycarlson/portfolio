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
    assert(id.length > 0, 'a page has a name');
    assert(step >= 0, 'the steps are counted from zero');

    const end = Math.min(at(find_scene(id).lasts, step), LONGEST);
    assert(end > WAITS, 'the step is over at once');

    return end;
}

export function find_scene(id: string): Scene {
    assert(id.length > 0, 'a page has a name');

    const scene = SCENES[id];
    assert(scene !== undefined, `there is no scene called ${id}`);

    return scene;
}

function find_start(id: string, step: number): number {
    assert(id.length > 0, 'a page has a name');
    assert(step >= 0, 'the steps are counted from zero');

    const earlier = Array.from({ length: step }, (_, index) => find_end(id, index));

    return earlier.reduce((sum, long) => sum + long, 0);
}

export function find_times({ strikes }: Listened, name: StrikeName): readonly number[] {
    assert(strikes.every(({ level }) => level > 0), 'nobody hears a silent sound');
    assert(name.length > 0, 'a sound has a name');

    const times = strikes.filter((strike) => strike.name === name).map(({ clock }) => clock);
    assert(times.every((time) => time >= 0), 'a sound comes before its step');

    return times;
}

export function list_moments(
    id: string,
    step: number,
    rate: number,
    longest = LONGEST,
): readonly Now[] {
    assert(id.length > 0, 'a page has a name');
    assert(rate > 0, 'the pictures stand still');
    assert(step >= 0, 'the steps are counted from zero');
    assert(longest > 0, 'nobody stays');

    const before = Math.max(0, step - 1);
    const long = Math.min(at(find_scene(id).lasts, step), longest);
    const starts = find_start(id, step);

    return Array.from({ length: Math.ceil(long * rate) }, (_, frame) => {
        const clock = frame / rate;

        return { aspect: ASPECT, before, clock, left: 0, step, time: starts + clock };
    });
}

export function listen(id: string, step: number, rate: number): Listened {
    assert(id.length > 0, 'a page has a name');
    assert(rate > 0, 'the pictures stand still');
    assert(step >= 0, 'the steps are counted from zero');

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
    assert(id.length > 0, 'a page has a name');
    assert(rate > 0, 'the pictures stand still');
    assert(step >= 0, 'the steps are counted from zero');

    if (step === 0) return [];

    const before = Math.max(0, step - 2);
    const from = find_end(id, step - 1) - WAITS;
    const starts = find_start(id, step - 1);

    return Array.from({ length: Math.ceil(WAITS * rate) }, (_, frame) => {
        const clock = from + frame / rate;

        return { aspect: ASPECT, before, clock, left: 0, step: step - 1, time: starts + clock };
    });
}
