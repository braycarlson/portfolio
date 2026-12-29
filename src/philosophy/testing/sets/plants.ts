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
    assert(area.length > 0, 'the area name is empty');
    assert(things.length > 0, 'the list of things is empty');
    assert(glow >= 0, 'the glow is negative');

    return things.map(([name, place]): Sprite => ({
        cast: 1,
        frame: find_thing(area, name),
        glow,
        place,
        sheet: area,
    }));
}

export function plant_garden({ area, clear, rows, seed }: Garden): Sprite[] {
    assert(area.length > 0, 'the area name is empty');
    assert(rows.length > 0, 'the garden has no rows');
    assert(seed >= 0, 'the seed is negative');
    assert(clear >= 0, 'the width of the clearing is negative');

    const random = create_random(seed);

    const sprites = rows.flatMap((row) => {
        const plants = plant_row(area, row, random);

        return row.frames ? plants.filter(({ place }) => Math.abs(place[0]) >= clear) : plants;
    });

    assert(sprites.length > 0, 'the list of sprites is empty');

    return sort_deep(sprites);
}

export function sort_deep(sprites: readonly Sprite[]): Sprite[] {
    assert(sprites.length > 0, 'the list of sprites is empty');

    return [...sprites].sort((left, right) => left.place[2] - right.place[2]);
}

function plant_row(area: AreaName, row: Row, random: Random): Sprite[] {
    assert(area.length > 0, 'the area name is empty');
    assert(row.names.length > 0, 'the row has no frame names');
    assert(typeof random === 'function', 'the random source is not a function');

    const { cast, gap, glow = 0, high = 0, names, size = 1, sway, z } = row;
    const count = Math.round(PERIOD / gap);
    assert(count > 0, 'the number of plants is not positive');
    assert(count <= ROW_MOST, 'the number of plants exceeds the maximum');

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
