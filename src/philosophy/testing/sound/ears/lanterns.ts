import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Color } from '../../cast/lanterns';
import { find_things, is_near, pan_to, type Seen } from '../seen';
import { strike, type Strike } from '../strikes';

const COLORS: readonly Color[] = Object.freeze(['grey', 'red', 'warm']);
const FLAMES_MOST = 256;
const FLARES = 0.4;
const FLICKERS = 1.6;
const GONE = 0.5;
const LIT = 0.1;
const MOVES_MOST = 14;
const PASSING = 0.55;
const ROW = 0.6;
const TOGETHER = 3;
const TUNE: readonly number[] = Object.freeze([2, 4, 3, 5, 7, 6, 4, 5, 3, 1, 2, 0]);

interface Flame {
    readonly color: Color;
    readonly lit: number;
    readonly place: Vector;
    readonly shown: Color;
    readonly turned: number;
}

interface Turn {
    readonly flame: Flame;
    readonly name: 'flicker' | 'light' | 'out' | 'red' | null;
}

export class Lanterns {
    private flames: readonly Flame[] = [];
    private passed = 0;

    public adopt(seen: Seen): void {
        assert(seen.now.clock >= 0, 'the step time is negative');

        this.flames = find_flames(seen);
        this.passed = 0;
        assert(this.flames.length <= FLAMES_MOST, 'the number of flames exceeds the maximum');
    }

    public follow(seen: Seen): Strike[] {
        assert(seen.now.time >= seen.now.clock, 'the scene time is less than the step time');
        assert(this.passed >= 0, 'the number of passed lanterns is negative');

        const turns = find_flames(seen).map((flame) => (
            read_turn(flame, find_same(this.flames, flame), seen.now.time)
        ));

        this.flames = turns.map(({ flame }) => flame);

        const walks = seen.moment.way > 0;

        return gather_alike(turns.flatMap(({ flame: { place }, name }, index): Strike[] => {
            if (name === null) return [];
            if (!is_near(seen, place[0])) return [];

            const pan = pan_to(seen, place[0]);

            if (name === 'flicker') return [strike(name, pan)];
            if (!walks) return [strike(name, pan, 1, name === 'light' ? index : null)];

            const note = at(TUNE, this.passed % TUNE.length);
            this.passed += 1;

            return [strike(name, pan, PASSING, note)];
        }));
    }
}

export function gather_alike(strikes: readonly Strike[]): Strike[] {
    assert(strikes.length <= FLAMES_MOST, 'the number of strikes exceeds the maximum');
    assert(TOGETHER > 1, 'the minimum group size is not greater than 1');

    const names = [...new Set(strikes.map(({ name }) => name))];

    return names.flatMap((name): Strike[] => {
        const alike = strikes.filter((other) => other.name === name);

        if (alike.length < TOGETHER) return alike;

        const middle = Math.floor(alike.length / 2);

        if (name !== 'light') return [at(alike, middle)];

        return [0, middle, alike.length - 1].map((index) => ({ ...at(alike, index), level: ROW }));
    });
}

function burns({ color, lit }: Flame): boolean {
    assert(lit >= 0, 'the light level is negative');
    assert(color !== 'grey' || lit === 0, 'the light level of a grey lantern is not 0');

    return lit >= LIT;
}

function find_flames(seen: Seen): Flame[] {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const found = [
        ...find_things(seen, 'common', 'lantern-'),
        ...find_things(seen, 'storm', 'lantern-'),
    ];

    const flames = found.map(({ name, sprite: { glow = 0, place } }): Flame => {
        const color = COLORS.find((word) => name.split('-').includes(word));
        assert(color !== undefined, `the name ${name} contains no color`);

        const shown = glow >= LIT ? color : 'grey';

        return { color, lit: glow, place, shown, turned: -Infinity };
    });

    return flames.sort((left, right) => left.place[0] - right.place[0]);
}

function find_same(flames: readonly Flame[], { place: [x, y, z] }: Flame): Flame | undefined {
    assert(flames.length <= FLAMES_MOST, 'the number of flames exceeds the maximum');
    assert(Number.isFinite(x + y + z), 'the position of the lantern is not finite');

    return flames.find(({ place }) => (
        Math.abs(place[0] - x) < MOVES_MOST && Math.abs(place[1] - y) < 2 && place[2] === z
    ));
}

function goes_out(flame: Flame, old: Flame): boolean {
    assert(flame.lit >= 0, 'the light level of the flame is negative');
    assert(old.lit >= 0, 'the previous light level is negative');

    if (old.lit < GONE) return false;
    if (flame.color === 'grey') return true;
    if (flame.color !== old.color) return false;
    return flame.lit < GONE && burns(flame);
}

function lights_up(flame: Flame, old: Flame): boolean {
    assert(flame.lit >= 0, 'the light level of the flame is negative');
    assert(old.lit >= 0, 'the previous light level is negative');

    if (!burns(flame)) return false;
    if (flame.color !== old.color) return true;
    return !burns(old) || flame.lit - old.lit > FLARES;
}

function read_turn(flame: Flame, old: Flame | undefined, time: number): Turn {
    assert(time >= 0, 'the time is negative');
    assert(flame.turned === -Infinity, 'the turn time of the new flame is already set');
    assert(!old || old.turned <= time, 'the previous turn is later than the scene time');

    if (!old) return { flame, name: null };

    const { shown, turned } = old;

    if (goes_out(flame, old)) {
        return { flame: { ...flame, shown: 'grey', turned: time }, name: 'out' };
    }

    if (!lights_up(flame, old)) return { flame: { ...flame, shown, turned }, name: null };

    const { color } = flame;
    const other = shown !== 'grey' && shown !== color;
    const flickers = other && time - turned < FLICKERS;
    const name = color === 'red' ? 'red' : 'light';

    return {
        flame: { ...flame, shown: color, turned: time },
        name: flickers ? 'flicker' : name,
    };
}
