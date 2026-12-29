import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { SHEETS, type SheetName } from '../../engine/sheets';
import { SLOT } from '../../sets/crag';
import { find_things, is_near, pan_to, read_number, type Seen, type Thing } from '../seen';
import { strike, type FlowName, type Strike, type StrikeName } from '../strikes';
import { find_slabs, find_way } from './slabs';

const DOWN = 'half-0';
const FLASH = 0.5;
const FLASH_TINT: Vector = Object.freeze([1.0, 0.98, 0.92] as const);
const GOLD_TINT: Vector = Object.freeze([2.3, 1.36, 0.52] as const);
const GONE = 0.5;
const LIT = 0.1;
const PLUMB = 3;
const SLOT_NEAR = 60;
const SMOKE_WIDE = 60;
const STRINGS_MOST = 10;
const TILTS = 3;

const ARRIVALS: readonly Arrival[] = Object.freeze([
    { name: 'smash', sheet: 'spill', start: 'puddle' },
    { name: 'ring', sheet: 'props', start: 'ring-' },
    { name: 'flag', sheet: 'common', start: 'flag-' },
]);

export interface Glide {
    readonly name: FlowName;
    readonly pan: number;
    readonly way: number;
}

interface Arrival {
    readonly name: StrikeName;
    readonly sheet: SheetName;
    readonly start: string;
}

interface Power {
    readonly power: number;
    readonly x: number;
}

interface Sort {
    readonly name: FlowName;
    readonly sheet: SheetName;
    readonly start: string;
}

export class Bottle {
    private most = 0;

    public follow(after: Seen, before: Seen): Strike[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

        const [bottle, last] = [after, before].map((seen) => (
            find_things(seen, 'spill', 'tilt-')[0]
        ));

        if (!bottle) return [];
        if (!last) return [];

        const [tilt, tilted] = [read_tilt(bottle), read_tilt(last)];
        const level = this.most / TILTS;
        const lands = tilted !== 0 && tilt * tilted <= 0;
        this.most = lands ? Math.abs(tilt) : Math.max(this.most, Math.abs(tilt));
        assert(level <= 1, 'the level of the clink is greater than 1');

        return lands ? [strike('clink', pan_to(after, bottle.sprite.place[0]), level)] : [];
    }

    public forget(): void {
        this.most = 0;
    }
}

export function hear_arrivals(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(ARRIVALS.length > 0, 'the list of arrivals is empty');

    return ARRIVALS.flatMap(({ name, sheet, start }) => {
        const [now, old] = [find_things(after, sheet, start), find_things(before, sheet, start)];
        const last = now[now.length - 1];

        if (!last) return [];
        if (now.length <= old.length) return [];

        return [strike(name, pan_to(after, last.sprite.place[0]))];
    });
}

export function hear_bells(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const now = find_things(after, 'common', 'wire-');
    const old = find_things(before, 'common', 'wire-');
    assert(now.length < STRINGS_MOST, 'the number of strings is not less than the limit');

    if (now.length !== old.length) return [];

    return now.flatMap((wire, index) => {
        if (at(old, index).name !== 'wire-0') return [];
        if (wire.name === 'wire-0') return [];
        if (wire.name === 'wire-off') return [];

        return [strike('bells', pan_to(after, wire.sprite.place[0]))];
    });
}

export function hear_landings(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const old = find_things(before, 'bridge', 'half-');

    const landed = find_things(after, 'bridge', DOWN).filter(({ sprite: { place } }) => (
        old.some(({ name, sprite }) => name !== DOWN && sprite.place[0] === place[0])
    ));

    const half = landed[0];
    assert(landed.length <= old.length, 'there are more landed halves than previous halves');

    return half ? [strike('thud', pan_to(after, half.sprite.place[0]))] : [];
}

export function hear_lights(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const [flash, flashed] = [find_power(after, FLASH_TINT), find_power(before, FLASH_TINT)];
    const [gold, golden] = [find_power(after, GOLD_TINT), find_power(before, GOLD_TINT)];
    assert(flash.power * gold.power === 0, 'the flash and the gold light are both lit');

    const opens = gold.power > 0 && golden.power === 0;

    if (opens) return [strike('opening', pan_to(after, gold.x))];
    return flash.power > flashed.power + FLASH ? [strike('shutter', pan_to(after, flash.x))] : [];
}

export function hear_scraps(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    const [now, old] = [after, before].map((seen) => (
        find_things(seen, 'common', 'scrap-').filter(({ sprite: { place } }) => (
            SLOT.every((value, axis) => Math.abs(value - at(place, axis)) < SLOT_NEAR)
        )).length
    )) as [number, number];

    return now < old ? [strike('flap', pan_to(after, SLOT[0]))] : [];
}

export function hear_smoke(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const now = find_things(after, 'common', 'smoke-');
    const old = find_things(before, 'common', 'smoke-');
    assert(SMOKE_WIDE > 0, 'the width of the smoke is not positive');

    const first = now.find(({ sprite }) => !old.some((cloud) => (
        Math.abs(cloud.sprite.place[0] - sprite.place[0]) < SMOKE_WIDE
    )));

    return first ? [strike('smoke', pan_to(after, first.sprite.place[0]))] : [];
}

export function hear_windows(after: Seen, before: Seen): Strike[] {
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    const old = new Map(find_things(before, 'caves', 'wall-').map(({ name, sprite }) => (
        [name, sprite.glow ?? 0]
    )));

    return find_things(after, 'caves', 'wall-').flatMap(({ name, sprite }) => {
        const { glow = 0, place } = sprite;
        const was = old.get(name) ?? 0;
        const pan = pan_to(after, place[0]);
        const [red, note] = [name.startsWith('wall-red-'), read_number(name)];
        assert(was >= 0, 'the previous glow of the window is negative');

        if (was >= GONE) return glow < GONE ? [strike('out', pan)] : [];
        if (was >= LIT) return [];
        if (glow < LIT) return [];
        return [red ? strike('red', pan) : strike('window', pan, 1, note)];
    });
}

export function watch_glides(after: Seen, before: Seen): Glide[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    return [
        find_lift(after, before),
        find_slab(after, before),
        find_slide(after, before, { name: 'slide', sheet: 'props', start: 'cardboard' }),
        find_slide(after, before, { name: 'slide', sheet: 'props', start: 'print-' }),
        find_turn(after, before, { name: 'bridge', sheet: 'bridge', start: 'half-' }),
        find_turn(after, before, { name: 'toy', sheet: 'props', start: 'toy-' }),
    ];
}

function find_lift(after: Seen, before: Seen): Glide {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    const [now, old] = [after, before].map((seen) => find_things(seen, 'props', 'pier-'));

    return find_most(after, 'bridge', now ?? [], (pier) => {
        const same = old?.find(({ name }) => name === pier.name);

        return same ? Math.abs(pier.sprite.place[1] - same.sprite.place[1]) : 0;
    });
}

function find_most(
    seen: Seen,
    name: FlowName,
    things: readonly Thing[],
    read_way: (thing: Thing) => number,
): Glide {
    assert(name.length > 0, 'the sound name is empty');
    assert(seen.now.aspect > 0, 'the aspect ratio is not positive');
    assert(things.length <= seen.moment.sprites.length, 'there are more things than sprites');

    const moved = things
        .filter(({ sprite: { place } }) => is_near(seen, place[0]))
        .map((thing) => ({ way: read_way(thing), x: thing.sprite.place[0] }))
        .sort((one, other) => other.way - one.way)[0];

    if (!moved) return { name, pan: 0, way: 0 };

    assert(moved.way >= 0, 'the distance covered by the thing is negative');

    return { name, pan: pan_to(seen, moved.x), way: moved.way };
}

function find_power({ moment }: Seen, tint: Vector): Power {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(tint.length === 3, 'the tint does not have 3 channels');

    const strongest = moment.halos
        .filter((halo) => halo.tint.every((value, axis) => Math.abs(value - at(tint, axis)) < 0.01))
        .sort((one, other) => other.power - one.power)[0];

    assert(!strongest || strongest.power >= 0, 'the power of the strongest halo is negative');

    return { power: strongest?.power ?? 0, x: strongest?.place[0] ?? 0 };
}

function find_slab(after: Seen, before: Seen): Glide {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    return find_most(after, 'grind', find_slabs(after), (slab) => find_way(slab, before));
}

function find_slide(after: Seen, before: Seen, { name, sheet, start }: Sort): Glide {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(name.length > 0, 'the sound name is empty');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(start.length > 0, 'the name prefix is empty');

    const now = find_things(after, sheet, start);
    const old = find_things(before, sheet, start);

    if (now.length !== old.length) return { name, pan: 0, way: 0 };

    return find_most(after, name, now, (thing) => (
        Math.abs(thing.sprite.place[0] - at(old, now.indexOf(thing)).sprite.place[0])
    ));
}

function find_turn(after: Seen, before: Seen, { name, sheet, start }: Sort): Glide {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(name.length > 0, 'the sound name is empty');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(start.length > 0, 'the name prefix is empty');

    const now = find_things(after, sheet, start);
    const old = find_things(before, sheet, start);

    if (now.length !== old.length) return { name, pan: 0, way: 0 };

    return find_most(after, name, now, (thing) => (
        thing.name === at(old, now.indexOf(thing)).name ? 0 : 1
    ));
}

function read_tilt({ name }: Thing): number {
    assert(name.startsWith('tilt-'), 'the name of the bottle does not start with tilt');

    const tilt = read_number(name) - PLUMB;
    assert(Math.abs(tilt) <= TILTS, 'the tilt of the bottle exceeds the maximum');

    return tilt;
}
