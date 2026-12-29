import { assert } from '@/assert';
import { string_up, type Garland } from '../cast/garlands';
import type { Sprite, Water } from '../engine/moment';
import { LAKE, plant_caves } from './caves';
import { sort_deep } from './plants';

const CLEAR = 4000;
const EDGE = 60;

export const CAUSEWAY = Object.freeze<Water>({ ...LAKE, clear: 0.9, front: EDGE });
export const ROPE: Garland = Object.freeze({
    knots: [[-560, 262], [0, 250], [560, 268]] as const,
    sag: 42,
    z: -120,
});

export const LAGOON: readonly Sprite[] = Object.freeze(build_lagoon());

function build_lagoon(): Sprite[] {
    const plants = plant_caves(47, CLEAR).filter(({ place }) => place[2] < EDGE);
    assert(plants.length > 0, 'the list of plants is empty');

    return sort_deep([...plants, ...string_up(ROPE)]);
}
