import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at } from '@/philosophy/engine/vector';
import type { Motes, Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { wrap } from '../engine/wrap';
import { LEANS } from './lanterns';

const CALM = 0.35;
const COLORS: readonly string[] = Object.freeze(['green', 'gold', 'green', 'rust']);
const GUST_SECONDS = 0.42;
const LEAVES = 22;
const PICTURES = 4;
const ROOM = 1500;
const TURNS = 9;

const FLIERS: readonly Flier[] = Object.freeze(let_go());

const DROPS = Object.freeze<Motes>({
    count: 460,
    drift: [-250, -880, 0],
    high: [900, 620, 260],
    long: 15,
    low: [-900, 0, -260],
    seed: 5,
    size: 0.9,
    speed: 0,
    tint: [0.62, 0.78, 0.92, 0.042],
    twinkle: 0,
});

interface Flier {
    readonly high: number;
    readonly speed: number;
    readonly start: number;
    readonly z: number;
}

export function blow(time: number, calm = 0): Part {
    assert(time >= 0, 'the time is negative');
    assert(calm >= 0, 'the time since the end of the storm is negative');

    return {
        sprites: FLIERS.flatMap(({ high, speed, start, z }, index): Sprite[] => {
            const way = start + time * speed;
            const before = Math.max(way - calm * speed, 0);

            if (Math.floor(way / ROOM) !== Math.floor(before / ROOM)) return [];

            const x = ROOM / 2 - wrap(way, ROOM);
            const bob = Math.sin(way * 0.011 + index) * 26 + Math.sin(way * 0.031) * 9;
            const color = at(COLORS, index % COLORS.length);
            const picture = Math.floor(time * TURNS + index) % PICTURES;

            return [{
                cast: 0,
                frame: find_thing('storm', `leaf-${color}-${picture}`),
                lit: 1.2,
                place: [x, Math.max(high + bob, 6), z],
                sheet: 'storm',
            }];
        }),
    };
}

export function find_lean(time: number, x: number, gusts: readonly number[]): number {
    assert(time >= 0, 'the time is negative');
    assert(Number.isFinite(x), 'the x coordinate is not finite');
    assert(gusts.every(Number.isFinite), 'the time of a gust is not finite');

    const sway = Math.sin(time * 5.1 - x * 0.012) * 0.13 + Math.sin(time * 2.3 - x * 0.007) * 0.10;

    const blows = gusts.map((start) => {
        const since = (time - start - x * -0.0004) / GUST_SECONDS;

        return Math.exp(-since * since) * 0.6;
    });

    const lean = Math.round(clamp(CALM + sway + Math.max(0, ...blows), 0, 1) * LEANS);
    assert(lean <= LEANS, 'the lean of the lantern exceeds the maximum');

    return lean;
}

export function rain(share: number): Part {
    assert(share >= 0, 'the strength of the rain is negative');
    assert(share <= 1, 'the strength of the rain is greater than 1');

    if (share === 0) return {};

    const [red, green, blue, power] = DROPS.tint;

    return { motes: [{ ...DROPS, tint: [red, green, blue, power * share] }] };
}

function let_go(): Flier[] {
    const random = create_random(17);

    const fliers = Array.from({ length: LEAVES }, (): Flier => ({
        high: 24 + random() * 330,
        speed: 420 + random() * 330,
        start: random() * ROOM,
        z: -180 + random() * 380,
    }));

    assert(fliers.every(({ speed }) => speed > 0), 'the speed of a leaf is not positive');

    return fliers;
}
