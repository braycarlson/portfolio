import { assert } from '@/assert';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { create_route, type Post } from '../cast/paths';
import type { Sprite } from '../engine/moment';
import { plant_peaks } from './peaks';
import { build, sort_deep, type Thing } from './plants';

const DEEP: Pair = Object.freeze([-190, 112] as const);
const FIELD: Pair = Object.freeze([-420, 190] as const);
const LANES = 3;
const POINTS = 21;
const SPAN: Pair = Object.freeze([-660, 720] as const);
const WAVE = 58;

export const LANE = -150;

export const PATCH: Post = Object.freeze({ deep: 62, place: [122, -40] as const, wide: 118 });

const POSTS: readonly Vector[] = Object.freeze([[-90, 0, -262], [306, 0, -196]]);

const THINGS: readonly Thing[] = Object.freeze([
    ['ice', [PATCH.place[0] + 10, 0, PATCH.place[1] - 26]],
    ...POSTS.map((place): Thing => ['post', place]),
]);

export const FLAMES: readonly Vector[] = Object.freeze(
    POSTS.map(([x, , z]): Vector => [x, 52, z + 1]),
);

export const SNOWFIELD: readonly Sprite[] = Object.freeze(build_field());

export const WALKS: readonly (readonly Pair[])[] = Object.freeze(
    Array.from({ length: LANES }, (_, index) => {
        const middle = DEEP[0] + (DEEP[1] - DEEP[0]) * (index / (LANES - 1));
        const deep: Pair = [middle - WAVE, middle + WAVE];

        return create_route({ deep, points: POINTS, seed: 300 + index, span: SPAN }, [PATCH]);
    }),
);

function build_field(): Sprite[] {
    const plants = plant_peaks(59).filter(({ place: [, y, z] }) => (
        y > 0 || z < FIELD[0] || z > FIELD[1]
    ));

    assert(at(plants, 0).sheet === 'mountains', 'the sheet of the first plant is not mountains');

    return sort_deep([...plants, ...build('mountains', THINGS)]);
}
