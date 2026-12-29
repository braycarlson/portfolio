import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import type { Halo } from '../../engine/moment';
import { find_things, is_near, pan_to, type Seen, type Thing } from '../seen';
import { strike, type Strike } from '../strikes';

const ALONE = 0.75;
const CROWD: Pair = Object.freeze([3, 8] as const);
const CROWD_LEAST = 0.45;
const CROWD_MOST = 45;
const FLASH_SIZE = 60;
const FLASH_TINT: Vector = Object.freeze([1.0, 0.82, 0.34] as const);
const SHELLS: readonly string[] = Object.freeze(['mite-', 'plum-', 'teal-']);
const STILL: readonly string[] = Object.freeze(['teal-lying', 'teal-startled']);
const WINGS: readonly string[] = Object.freeze(['teal-flying', 'teal-opening']);

export interface Scurry {
    readonly count: number;
    readonly pan: number;
}

export function find_beetles(seen: Seen): Thing[] {
    assert(seen.now.clock >= 0, 'the step time is negative');
    assert(SHELLS.length > 0, 'the list of shells is empty');

    return SHELLS.flatMap((shell) => find_things(seen, 'common', shell));
}

export function find_skitter(count: number): number {
    assert(count >= 0, 'the number of beetles is negative');
    assert(ALONE < 1, 'the level for 1 beetle is not less than 1');

    const loud = count === 0 ? 0 : Math.min(1, ALONE + (count - 1) * (1 - ALONE));
    const level = Math.max(0, loud) * (1 - smooth(...CROWD, count));
    assert(level <= 1, 'the level of the beetles is greater than 1');

    return level;
}

export function find_swarm(count: number): number {
    assert(count >= 0, 'the number of beetles is negative');
    assert(CROWD_LEAST < 1, 'the minimum level of a crowd is not less than 1');

    const size = CROWD_LEAST + (1 - CROWD_LEAST) * smooth(CROWD[1], CROWD_MOST, count);
    const level = size * smooth(...CROWD, count);
    assert(level <= 1, 'the level of the crowd is greater than 1');

    return level;
}

export function hear_catches(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const old = find_flashes(before);
    const flashes = find_flashes(after);
    const spills = find_things(after, 'spill', 'puddle').length > 0;
    assert(old.length <= before.moment.halos.length, 'there are more flashes than halos');

    if (spills) return [];

    return flashes
        .filter(({ place }) => !old.some((other) => is_same(other.place, place)))
        .map(({ place }) => strike('catch', pan_to(after, place[0])));
}

export function watch_flight(seen: Seen): Scurry {
    assert(seen.now.clock >= 0, 'the step time is negative');
    assert(WINGS.length > 0, 'the list of flying poses is empty');

    return gather(seen, find_beetles(seen).filter(({ name }) => WINGS.includes(name)));
}

export function watch_run(after: Seen, before: Seen): Scurry {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    const stood = new Set(find_beetles(before).map(({ sprite: { place } }) => place.join()));

    return gather(after, find_beetles(after).filter(({ name, sprite: { place } }) => {
        if (STILL.includes(name)) return false;
        if (WINGS.includes(name)) return false;
        return !stood.has(place.join());
    }));
}

function find_flashes({ moment }: Seen): Halo[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(FLASH_SIZE > 0, 'the size of the flash is not positive');

    return moment.halos.filter(({ size, tint }) => (
        size === FLASH_SIZE && is_same(tint, FLASH_TINT)
    ));
}

function gather(seen: Seen, beetles: readonly Thing[]): Scurry {
    assert(seen.now.aspect > 0, 'the aspect ratio is not positive');
    assert(beetles.length <= seen.moment.sprites.length, 'there are more beetles than sprites');

    const near = beetles.filter(({ sprite: { place } }) => is_near(seen, place[0]));
    const sum = near.reduce((all, { sprite: { place } }) => all + pan_to(seen, place[0]), 0);
    const pan = sum / Math.max(near.length, 1);
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    return { count: near.length, pan };
}

function is_same(one: Vector, other: Vector): boolean {
    assert(one.every(Number.isFinite), 'the first vector is not finite');
    assert(other.every(Number.isFinite), 'the second vector is not finite');

    return one.every((value, axis) => Math.abs(value - at(other, axis)) < 0.01);
}
