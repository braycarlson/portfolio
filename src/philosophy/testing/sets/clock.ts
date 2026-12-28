import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import { string_up, type Garland } from '../cast/garlands';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { plant_caves } from './caves';
import { sort_deep } from './plants';

const CLEAR = 420;

export const AXLE: Vector = Object.freeze([118, 236, -110] as const);

export const ROPE: Garland = Object.freeze({
    knots: [[-600, 300], [-40, 330], [600, 300]] as const,
    sag: 38,
    z: -150,
});

export const CLOCK: readonly Sprite[] = Object.freeze(build_clock());

function build_clock(): Sprite[] {
    const pillar: Sprite = {
        cast: 1,
        frame: find_thing('caves', 'column'),
        glow: 0.5,
        place: [AXLE[0], 0, AXLE[2] - 20],
        sheet: 'caves',
    };

    const plants = plant_caves(53, CLEAR);
    assert(plants.length > 0, 'nothing grows around the clock');

    return sort_deep([...plants, pillar, ...string_up(ROPE)]);
}
