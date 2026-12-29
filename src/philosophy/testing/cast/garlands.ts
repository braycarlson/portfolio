import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { hang, type Kind, type Light } from './lanterns';

const PIECE = 32;
const PIECES_MOST = 400;
const RISE_MOST = 12;

export interface Garland {
    readonly knots: readonly Pair[];
    readonly sag: number;
    readonly z: number;
}

export interface Bulb extends Light {
    readonly kind: Kind;
    readonly lean?: number;
    readonly x: number;
}

export function find_height({ knots, sag }: Garland, x: number): number {
    assert(knots.length > 1, 'the rope has fewer than 2 knots');
    assert(sag >= 0, 'the sag of the rope is negative');
    assert(Number.isFinite(x), 'the x coordinate is not finite');

    const next = knots.findIndex(([end]) => end >= x);
    const index = clamp(next < 0 ? knots.length - 1 : next, 1, knots.length - 1);
    const [from, to] = [at(knots, index - 1), at(knots, index)];
    const share = clamp((x - from[0]) / (to[0] - from[0]), 0, 1);

    const height = from[1] + (to[1] - from[1]) * share - sag * 4 * share * (1 - share);
    assert(height > 0, 'the height of the rope is not positive');

    return height;
}

export function hang_on(garland: Garland, bulb: Bulb, time: number): Part {
    assert(garland.knots.length > 1, 'the rope has fewer than 2 knots');
    assert(bulb.share >= 0, 'the light level of the lantern is negative');
    assert(time >= 0, 'the time is negative');

    const { x, ...lantern } = bulb;
    const y = Math.round(find_height(garland, x));

    return hang({ ...lantern, place: [x, y, garland.z + 1], time });
}

export function string_up(garland: Garland): Sprite[] {
    assert(garland.knots.length > 1, 'the rope has fewer than 2 knots');
    assert(garland.sag >= 0, 'the sag of the rope is negative');

    const { knots, z } = garland;
    const from = at(knots, 0)[0];
    const count = Math.round((at(knots, knots.length - 1)[0] - from) / PIECE);
    assert(count > 0, 'the number of rope pieces is not positive');
    assert(count <= PIECES_MOST, 'the number of rope pieces exceeds the maximum');

    const heights = Array.from({ length: count + 1 }, (_, index) => (
        Math.round(find_height(garland, from + index * PIECE))
    ));

    return Array.from({ length: count }, (_, index): Sprite => {
        const [left, right] = [at(heights, index), at(heights, index + 1)];
        const rise = right - left;
        assert(Math.abs(rise) <= RISE_MOST, 'the rise of a rope piece exceeds the maximum');

        return {
            cast: 0,
            frame: find_thing('common', `cord-${rise + RISE_MOST}`),
            place: [from + index * PIECE, left, z],
            sheet: 'common',
        };
    });
}
