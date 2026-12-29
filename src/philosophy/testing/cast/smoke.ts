import { assert } from '@/assert';
import { is_vector, type Vector } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { wrap } from '../engine/wrap';

const AGES = 8;
const CLOUDS = 9;
const DRIFT = 58;
const HIGH = 156;
const SECONDS = 5.4;

export function rise(place: Vector, since: number): Part {
    assert(is_vector(place), 'the position is not a valid vector');
    assert(Number.isFinite(since), 'the time since the start of the smoke is not finite');

    const [x, y, z] = place;

    const sprites = Array.from({ length: CLOUDS }, (_, index): Sprite[] => {
        const turns = since / SECONDS - index / CLOUDS;

        if (turns < 0) return [];

        const age = wrap(turns, 1);
        const sway = Math.sin(age * 9 + index * 2.4) * 5 * age;

        return [{
            cast: 0,
            frame: find_thing('common', `smoke-${index % 2 === 0 ? 'a' : 'b'}-${find_age(age)}`),
            place: [x - DRIFT * age * age + sway, y + HIGH * age * (1.2 - 0.2 * age), z],
            sheet: 'common',
        }];
    });

    return { sprites: sprites.flat() };
}

function find_age(share: number): number {
    assert(share >= 0, 'the age of the cloud is negative');
    assert(share <= 1, 'the age of the cloud is greater than 1');

    return Math.min(Math.floor(share * AGES), AGES - 1);
}
