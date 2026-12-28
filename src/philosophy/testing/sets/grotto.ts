import { assert } from '@/assert';
import { string_up, type Garland } from '../cast/garlands';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { plant_caves } from './caves';
import { sort_deep } from './plants';

const CLEAR = 420;

export const ROPE: Garland = Object.freeze({
    knots: [[-640, 300], [-190, 286], [260, 296], [640, 286]] as const,
    sag: 36,
    z: -130,
});

export const GROTTO: readonly Sprite[] = Object.freeze(build_grotto());

function build_grotto(): Sprite[] {
    const things: Sprite[] = [
        {
            cast: 1,
            frame: find_thing('caves', 'home'),
            glow: 0.8,
            place: [292, 0, -166],
            sheet: 'caves',
        },
        {
            cast: 1,
            frame: find_thing('caves', 'mushroom'),
            glow: 0.9,
            place: [-420, 0, -190],
            sheet: 'caves',
        },
    ];

    const plants = plant_caves(61, CLEAR).filter(({ place }) => (
        Math.abs(place[2] + 210) > 20 || Math.abs(place[0] - 292) > 96
    ));

    assert(plants.length > 0, 'nothing grows in the grotto');

    return sort_deep([...plants, ...things, ...string_up(ROPE)]);
}
