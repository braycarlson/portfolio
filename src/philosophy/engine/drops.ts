import { assert } from '@/assert';
import { mix } from './easing';
import { GRAVITY } from './measures';
import { create_random, type Random } from './random';
import { add, is_vector, scale, type Vector } from './vector';
import { WAKE_MEASURES, type Wake } from './wakes';
import type { Pond } from './pond';

const CARRIED = 0.35;
const DROPS_PER_PACE = 11;
const DROPS_PER_RISE = 5;
const PACE_LEAST = 3;
const PACE_MOST = 10;
const RING_SHARE = 0.4;
const RING_SIZE = 0.15;
const RUSH_MOST = 1.3;
const SEED = 41;
const SIZE_LARGEST = 0.06;
const SIZE_RINGS = 0.028;
const SIZE_SMALLEST = 0.013;
const SPURTS_MAX = 4;
const SPURT_LEAN = 0.35;
const SPURT_PACE = 2.6;
const SPURT_SIZES = Object.freeze([0.035, 0.075] as const);
const STEEP_FIRST = 0.95;
const STEEP_LAST = 1.35;
const TRAIL_MOST = 0.96;
const TRAIL_TOTAL = 16;
const TRIES_MAX = 6;

export const DROP_FLOATS = 8;
export const DROP_TOTAL = 256;

export interface Wader {
    readonly size: number;
    readonly spot: Vector;
    readonly velocity: Vector;
}

interface Drop {
    readonly pace: Vector;
    readonly size: number;
    readonly spot: Vector;
}

export class Drops {
    private drops: readonly Drop[] = [];
    private due = 0;
    private random: Random = create_random(SEED);

    private add(drop: Drop): void {
        assert(drop.size > 0, 'the size of the drop is not positive');
        assert(is_vector(drop.pace, drop.spot), 'the drop has an invalid velocity or position');

        this.drops = [...this.drops, drop].slice(-DROP_TOTAL);
    }

    private find_tip({ leading, seed }: Wake): number {
        assert(Number.isFinite(seed), 'the seed of the wake is not finite');
        assert(Math.hypot(...leading) < 1, 'the lead of the wake is not less than 1');

        let turn = 0;

        for (let guard = 0; guard < TRIES_MAX; guard += 1) {
            turn = 2 * Math.PI * this.random();

            const lobes = 0.45 * Math.cos(5 * (turn + seed))
                + 0.35 * Math.cos(7 * (turn + seed))
                + 0.3 * Math.cos(13 * (turn + seed));

            const ahead = leading[0] * Math.cos(turn) + leading[1] * Math.sin(turn);

            if (this.random() < 0.4 + 0.45 * lobes + ahead) break;
        }

        assert(Number.isFinite(turn), 'the angle of the drop on the rim is not finite');

        return turn;
    }

    private pick_size(): number {
        const size = mix(SIZE_SMALLEST, SIZE_LARGEST, this.random() ** 2.2);
        assert(size > 0, 'the size of the drop is not positive');

        return size;
    }

    public get count(): number {
        assert(this.drops.length <= DROP_TOTAL, 'the number of drops exceeds the capacity');

        return this.drops.length;
    }

    public advance(elapsed: number, pond: Pond): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(pond !== null, 'the pond is null');

        const moved = this.drops.map(({ pace, size, spot }) => {
            const after = add(pace, [0, -GRAVITY * elapsed, 0]);

            return { pace: after, size, spot: add(spot, scale(add(pace, after), elapsed / 2)) };
        });

        const flying = moved.filter(({ pace, spot }) => Math.max(pace[1], spot[1]) > 0);

        for (const drop of moved) {
            if (flying.includes(drop)) continue;
            if (drop.size < SIZE_RINGS) continue;

            pond.cues.add('drop', drop.spot, drop.size / SIZE_LARGEST);
            pond.ripple(drop.spot[0], drop.spot[2], RING_SIZE, RING_SHARE * drop.size);
        }

        this.drops = flying;
    }

    public clear(): void {
        this.drops = [];
        this.due = 0;
        this.random = create_random(SEED);
    }

    public fling(wake: Wake, { size, spot, velocity }: Wader, elapsed: number): void {
        assert(wake.hole >= 0, 'the radius of the hole is negative');
        assert(size > 0, 'the size of the wader is not positive');
        assert(is_vector(spot, velocity), 'the wader has an invalid position or velocity');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { center, hole } = wake;
        const pace = Math.abs(velocity[1]);
        const parts = hole > 0 && spot[1] * velocity[1] < 0;

        if (!parts) return;
        if (pace < PACE_LEAST) return;

        const rush = Math.min(RUSH_MOST, Math.abs(spot[1]) / hole);
        const share = velocity[1] < 0 ? DROPS_PER_PACE : DROPS_PER_RISE;
        this.due += share * (pace - PACE_LEAST) * rush * pace / size * elapsed;

        const total = Math.min(Math.floor(this.due), DROP_TOTAL);
        const deep = 1 - Math.abs(spot[1]) / size;
        const reach = hole + WAKE_MEASURES.wake_lip;
        this.due -= total;

        for (let index = 0; index < total; index += 1) {
            const turn = this.find_tip(wake);
            const [across, along] = [Math.cos(turn), Math.sin(turn)];
            const steep = mix(STEEP_FIRST, STEEP_LAST, deep) + 0.3 * (this.random() - 0.5);
            const speed = Math.min(PACE_MOST, pace * rush * (0.5 + 0.55 * this.random()));
            const [x, z] = [center[0] + across * reach, center[1] + along * reach];

            this.add({
                pace: [
                    speed * Math.cos(steep) * across + CARRIED * velocity[0],
                    speed * Math.sin(steep),
                    speed * Math.cos(steep) * along + CARRIED * velocity[2],
                ],
                size: this.pick_size() * (0.7 + 0.6 * deep),
                spot: [x, Math.max(0, wake.height_at(x, z)), z],
            });
        }
    }

    public pack(): Float32Array {
        assert(this.drops.length <= DROP_TOTAL, 'the number of drops exceeds the capacity');

        const packed = new Float32Array(DROP_TOTAL * DROP_FLOATS);

        for (const [index, { pace, size, spot }] of this.drops.entries()) {
            packed.set([...spot, size, ...pace, 0], index * DROP_FLOATS);
        }

        return packed;
    }

    public spurt(wake: Wake): void {
        assert(wake.spurt > 0, 'the spurt speed of the wake is not positive');

        const [x, z] = wake.center;
        const total = Math.min(SPURTS_MAX, Math.floor(wake.spurt / SPURT_PACE));
        let pace = wake.spurt;

        for (let index = 0; index < total; index += 1) {
            const across = SPURT_LEAN * (this.random() - 0.5);
            const along = SPURT_LEAN * (this.random() - 0.5);
            const size = mix(...SPURT_SIZES, this.random()) * (1 - 0.12 * index);
            const spot = [x + 0.2 * across, wake.height_at(x, z), z + 0.2 * along] as const;
            this.add({ pace: [across, pace, along], size, spot });
            pace += (0.05 + 0.13 * this.random()) * wake.spurt;
        }
    }

    public trail({ size, spot, velocity }: Wader): void {
        assert(size > 0, 'the size of the wader is not positive');
        assert(is_vector(spot, velocity), 'the wader has an invalid position or velocity');

        if (velocity[1] < PACE_LEAST) return;

        for (let index = 0; index < TRAIL_TOTAL; index += 1) {
            const turn = 2 * Math.PI * this.random();
            const aside = 0.6 * size * Math.sqrt(this.random());
            const low = Math.sqrt(size ** 2 - aside ** 2);
            const kept = mix(0.3, TRAIL_MOST, this.random());

            this.add({
                pace: scale(velocity, kept),
                size: this.pick_size(),
                spot: add(spot, [aside * Math.cos(turn), -low, aside * Math.sin(turn)]),
            });
        }
    }
}
