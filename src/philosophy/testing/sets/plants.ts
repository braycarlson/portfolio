import { assert } from '@/assert';
import { create_random, type Random } from '@/philosophy/engine/random';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import type { AreaName, Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { PERIOD } from '../engine/wrap';

const JITTER = 0.36;
const ROW_MOST = 400;

export interface Row {
    readonly cast: number;
    readonly frames?: boolean;
    readonly gap: number;
    readonly glow?: number;
    readonly high?: number;
    readonly names: readonly string[];
    readonly size?: number;
    readonly sway: number;
    readonly z: Pair;
}

export interface Garden {
    readonly area: AreaName;
    readonly clear: number;
    readonly rows: readonly Row[];
    readonly seed: number;
}

export type Thing = readonly [string, Vector];

export function build(area: AreaName, things: readonly Thing[], glow = 0): Sprite[] {
    assert(area.length > 0, 'the things stand nowhere');
    assert(things.length > 0, 'there is nothing to build');
    assert(glow >= 0, 'light is never negative');

    return things.map(([name, place]): Sprite => ({
        cast: 1,
        frame: find_thing(area, name),
        glow,
        place,
        sheet: area,
    }));
}

export function plant_garden({ area, clear, rows, seed }: Garden): Sprite[] {
    assert(area.length > 0, 'the garden is nowhere');
    assert(rows.length > 0, 'the garden has no rows');
    assert(seed >= 0, 'the seed is not below zero');
    assert(clear >= 0, 'the clearing has no width');

    const random = create_random(seed);

    const sprites = rows.flatMap((row) => {
        const plants = plant_row(area, row, random);

        return row.frames ? plants.filter(({ place }) => Math.abs(place[0]) >= clear) : plants;
    });

    assert(sprites.length > 0, 'nothing grows here');

    return sort_deep(sprites);
}

export function sort_deep(sprites: readonly Sprite[]): Sprite[] {
    assert(sprites.length > 0, 'there is nothing to sort');

    return [...sprites].sort((left, right) => left.place[2] - right.place[2]);
}

function plant_row(area: AreaName, row: Row, random: Random): Sprite[] {
    assert(area.length > 0, 'the garden is nowhere');
    assert(row.names.length > 0, 'nothing grows in this row');
    assert(typeof random === 'function', 'the row is left to chance');

    const { cast, gap, glow = 0, high = 0, names, size = 1, sway, z } = row;
    const count = Math.round(PERIOD / gap);
    assert(count > 0, 'the row is empty');
    assert(count <= ROW_MOST, 'the row is too dense');

    return Array.from({ length: count }, (_, index): Sprite => {
        const share = (index + 0.5 + (random() - 0.5) * 2 * JITTER) / count;

        return {
            cast,
            flip: random() > 0.5,
            frame: find_thing(area, at(names, index % names.length)),
            glow,
            place: [(share - 0.5) * PERIOD, high, z[0] + random() * (z[1] - z[0])],
            sheet: area,
            size,
            sway,
        };
    });
}
