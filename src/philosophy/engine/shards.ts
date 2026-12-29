import { assert } from '@/assert';
import { clamp } from './easing';
import { at, dot, type Vector } from './vector';
import type { Random } from './random';

export const SHARD_TOTAL = 96;

const GOLDEN_ANGLE = 2.399963;
const PROBES = 9000;
const TRIES = 3;

export interface Shards {
    readonly homes: readonly Vector[];
    readonly reaches: readonly number[];
    readonly seeds: Float32Array;
}

function create_seeds(random: Random): readonly Vector[] {
    assert(typeof random === 'function', 'the random source is not a function');

    const seeds: Vector[] = [];

    for (let index = 0; index < SHARD_TOTAL; index += 1) {
        let best: Vector = [0, -1, 0];
        let widest = -1;

        for (let attempt = 0; attempt < TRIES; attempt += 1) {
            const y = -random();
            const turn = 2 * Math.PI * random();
            const flat = Math.sqrt(1 - y * y);
            const spot = [flat * Math.cos(turn), y, flat * Math.sin(turn)] as const;
            const gaps = seeds.map((other) => Math.acos(clamp(dot(spot, other), -1, 1)));
            const gap = Math.min(9, ...gaps);

            if (gap > widest) {
                widest = gap;
                best = spot;
            }
        }

        seeds.push(best);
    }

    return seeds;
}

function find_nearest(seeds: Float32Array, x: number, y: number, z: number) {
    assert(seeds.length === SHARD_TOTAL * 4, 'the length of the seed data is incorrect');
    assert(Number.isFinite(x + y + z), 'the position of the probe is not finite');

    let closest = -2;
    let owner = 0;

    for (let index = 0; index < SHARD_TOTAL; index += 1) {
        const place = index * 4;
        const near = x * at(seeds, place) + y * at(seeds, place + 1) + z * at(seeds, place + 2);

        if (near > closest) {
            closest = near;
            owner = index;
        }
    }

    return { closest, owner };
}

function measure_reach(seeds: Float32Array): readonly number[] {
    assert(seeds.length === SHARD_TOTAL * 4, 'the length of the seed data is incorrect');

    const reach = Array.from({ length: SHARD_TOTAL }, () => 0);

    for (let index = 0; index < PROBES; index += 1) {
        const y = 0.06 - 1.06 * (index + 0.5) / PROBES;
        const turn = index * GOLDEN_ANGLE;
        const flat = Math.sqrt(1 - y * y);
        const x = flat * Math.cos(turn);
        const { closest, owner } = find_nearest(seeds, x, y, flat * Math.sin(turn));
        reach[owner] = Math.max(at(reach, owner), Math.acos(clamp(closest, -1, 1)));
    }

    return reach;
}

export function create_shards(random: Random): Shards {
    assert(typeof random === 'function', 'the random source is not a function');

    const homes = create_seeds(random);
    const seeds = new Float32Array(homes.flatMap((home) => [...home, 0]));

    return { homes, reaches: measure_reach(seeds), seeds };
}
