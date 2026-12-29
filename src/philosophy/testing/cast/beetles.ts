import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import type { Vector } from '@/philosophy/engine/vector';
import type { Halo } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { go_round, type Post } from './paths';

const BURST_SECONDS = 0.9;
const CROWD_MOST = 256;
const FALL = 60;
const PICTURES = 4;
const SPARKS = 11;
const SPARK_TINT: Vector = Object.freeze([1.0, 0.82, 0.34] as const);
const TURN = 2.399963;

export const STRIDE = 26;

export type Shell = 'mite' | 'plum' | 'teal';
export type Pose = 'flying' | 'lying' | 'opening' | 'startled';

export interface Beetle {
    readonly flip?: boolean;
    readonly lit?: number;
    readonly place: Vector;
    readonly pose?: Pose;
    readonly shell: Shell;
    readonly size?: number;
    readonly way: number;
}

export function burst(place: Vector, since: number): Part {
    assert(place[1] >= 0, 'the y coordinate of the beetle is negative');
    assert(Number.isFinite(since), 'the time since the catch is not finite');

    if (since < 0) return {};
    if (since > BURST_SECONDS) return {};

    const [x, y, z] = place;
    const share = since / BURST_SECONDS;
    const left = (1 - share) * (1 - share);
    const out = 1 - Math.exp(-5 * since);

    const sparks = Array.from({ length: SPARKS }, (_, index): Halo => {
        const angle = index * TURN;
        const far = (26 + index * 7 % 30) * out;
        const high = y + 12 + (Math.sin(angle) * 0.5 + 0.7) * far - FALL * since * since;

        return {
            place: [x + Math.cos(angle) * far, Math.max(3, high), z + 4],
            power: 0.9 * left,
            size: 5 + index % 3 * 2,
            tint: SPARK_TINT,
        };
    });

    const flash: Halo = {
        place: [x, y + 12, z + 6],
        power: 0.55 * (1 - smooth(0, 0.22, since)),
        size: 60,
        tint: SPARK_TINT,
    };

    return { halos: [flash, ...sparks] };
}

export function crawl(beetle: Beetle): Part {
    assert(beetle.place[1] >= 0, 'the y coordinate of the beetle is negative');
    assert(beetle.size !== 0, 'the size of the beetle is zero');
    assert(Number.isFinite(beetle.way), 'the distance covered by the beetle is not finite');

    const { flip = false, lit = 1, place, pose, shell, size = 1, way } = beetle;
    const [x, y, z] = place;
    const picture = Math.floor(Math.abs(way) / STRIDE * PICTURES) % PICTURES;
    const name = pose ? `teal-${pose}` : `${shell}-${picture}`;

    return {
        contacts: y > 6 ? [] : [{ place: [x, z], share: 0.5 * lit, wide: 17 * size }],
        sprites: [{
            flip,
            frame: find_thing('common', name),
            lit,
            place,
            sheet: 'common',
            size,
        }],
    };
}

export function gather(beetles: readonly Beetle[]): Part {
    assert(beetles.length < CROWD_MOST, 'the number of beetles is not less than the limit');
    assert(beetles.every(({ way }) => Number.isFinite(way)), 'a covered distance is not finite');

    const parts = beetles.map(crawl);

    return {
        contacts: parts.flatMap(({ contacts = [] }) => contacts),
        sprites: parts.flatMap(({ sprites = [] }) => sprites),
    };
}

export function steer(beetle: Beetle, posts: readonly Post[]): Beetle {
    assert(beetle.place.every(Number.isFinite), 'the position of the beetle is not finite');
    assert(posts.length > 0, 'the list of posts is empty');

    const [x, y, z] = beetle.place;
    const [, side] = go_round([x, z], posts);

    return { ...beetle, place: [x, y, side] };
}
