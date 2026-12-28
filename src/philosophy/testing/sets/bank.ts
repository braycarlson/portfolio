import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { burst, crawl, type Shell } from '../cast/beetles';
import { gesture, STANDS } from '../cast/gestures';
import { hang, type Kind, type Light } from '../cast/lanterns';
import { carry, choose_place } from '../cast/party';
import type { AreaName, Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { sort_deep } from './plants';
import { FIREFLIES, plant_woods } from './woods';

const CLEAR = 420;
const DEEP = -92;
const HOOKS: readonly Pair[] = Object.freeze([
    [-163, 95],
    [-64, 99],
    [29, 106],
    [137, 101],
    [236, 100],
]);

const KINDS: readonly Kind[] = Object.freeze(['round', 'drop', 'oval', 'round', 'wide']);
const OUT_SECONDS = 0.7;
const PATH = 20;
const WAY = 90;

export const ASIDE: Vector = Object.freeze([-294, 0, 4] as const);
export const ASIDE_NARROW: Vector = Object.freeze([-146, 0, -58] as const);
export const BURROWS: readonly number[] = Object.freeze([-202, -101, 0, 101, 202]);
export const BANK: readonly Sprite[] = Object.freeze(build_bank('forest', plant_woods(23, CLEAR)));

export interface Lodger {
    readonly caught?: number;
    readonly comes: number;
    readonly index: number;
    readonly shell: Shell;
}

export function attend(now: Now, narrow = ASIDE_NARROW, script = STANDS): Part[] {
    assert(now.time >= now.clock, 'the step is older than the scene');
    assert(script.beats.length > 0, 'she does nothing at all');
    assert(narrow[1] === 0, 'she stands on the ground');

    return [{ motes: [FIREFLIES] }, stand_aside(now, narrow, script)];
}

export function build_bank(area: AreaName, plants: readonly Sprite[]): Sprite[] {
    assert(area.length > 0, 'the bank is nowhere');
    assert(plants.length > 0, 'nothing grows around the bank');

    const frame = find_thing(area, 'bank');

    return sort_deep([...plants, { cast: 0, frame, place: [0, 0, DEEP], sheet: area }]);
}

export function hang_row(lights: readonly Light[], time: number, hooks = HOOKS): Part[] {
    assert(lights.length === BURROWS.length, 'every burrow has a lantern');
    assert(hooks.length === BURROWS.length, 'every burrow has a branch');
    assert(time >= 0, 'time ran backwards');

    return lights.map((light, index) => {
        const [x, y] = at(hooks, index);

        return hang({ ...light, kind: at(KINDS, index), place: [x, y, DEEP + 2], time });
    });
}

export function lodge({ caught = Infinity, comes, index, shell }: Lodger, clock: number): Part {
    assert(caught > comes, 'the beetle is caught before it comes out');
    assert(index < BURROWS.length, 'there are fewer burrows');
    assert(shell.length > 0, 'a beetle has a color');
    assert(clock >= 0, 'the step has not begun');

    const out = smooth(comes, comes + OUT_SECONDS, clock);
    const place: Vector = [at(BURROWS, index), mix(2, 0, out), mix(DEEP + 3, PATH, out)];

    if (clock >= caught) return burst(place, clock - caught);

    return crawl({ lit: clamp((clock - comes + 0.5) / 0.8, 0, 1), place, shell, way: out * WAY });
}

export function stand_aside(now: Now, narrow = ASIDE_NARROW, script = STANDS): Part {
    assert(now.time >= now.clock, 'the step is older than the scene');
    assert(script.beats.length > 0, 'she does nothing at all');
    assert(narrow[1] === 0, 'she stands on the ground');

    return carry(gesture(script, now, choose_place(now, ASIDE, narrow)), now.time);
}
