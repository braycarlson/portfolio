import { assert } from '@/assert';
import { Cues } from './cues';
import { create_ring_curves } from './curves';
import { GRAVITY } from './measures';
import { Ripples, RIPPLES, type RippleKind } from './ripples';
import { is_vector, type Vector } from './vector';
import {
    create_spread,
    Wake,
    WAKE_CURVE_REACH,
    WAKE_MEASURES,
    type Spread,
    type Swell,
} from './wakes';

const LULL_HEIGHT = 0.0045;
const OPEN_MAX = 4;
const RING_FLOATS = 4;
const RINGS_MAX = 96;
const SEED_STRIDE = 2.4;
const STRENGTH_MIN = 0.0015;
const WAKE_FLOATS = 4;

const LULLS = Object.freeze([
    { phase: 0.3, x: 0.42, z: 0.21 },
    { phase: 2.1, x: -0.19, z: 0.58 },
    { phase: 4.4, x: 0.51, z: -0.62 },
]);

export const POND_MEASURES = Object.freeze({
    lull_total: LULLS.length,
    ring_far: RIPPLES.far_max,
    ring_late: RIPPLES.late_max,
    ring_total: RINGS_MAX,
    ...WAKE_MEASURES,
});

export interface Ring {
    readonly kind: RippleKind;
    late: number;
    readonly size: number;
    readonly source: number | null;
    readonly strength: number;
    readonly x: number;
    readonly z: number;
}

export type RingPlan = Omit<Ring, 'late'>;

export class Pond {
    private rings: readonly Ring[] = [];
    private readonly spread: Spread;
    private time = 0;
    private woken = 0;

    public readonly cues = new Cues();
    public readonly ripples: Ripples;
    public wakes: readonly Wake[] = [];

    constructor() {
        const curves = create_ring_curves(Math.max(RIPPLES.curve_reach, WAKE_CURVE_REACH));
        this.ripples = new Ripples(curves);
        this.spread = create_spread(curves);
    }

    private add(plan: RingPlan): void {
        assert(plan.size > 0, 'the size of the ring is not positive');

        if (Math.abs(plan.strength) < STRENGTH_MIN) return;

        const rings = [...this.rings, { ...plan, late: 0 }];

        if (rings.length > RINGS_MAX) {
            const faint = rings.reduce((worst, ring) => {
                const left = Math.abs(ring.strength) / (1 + ring.late);

                return left < Math.abs(worst.strength) / (1 + worst.late) ? ring : worst;
            });

            this.rings = rings.filter((ring) => ring !== faint);
        } else {
            this.rings = rings;
        }
    }

    private lull(x: number, z: number): Swell {
        assert(Number.isFinite(x + z), 'the position is not finite');

        return LULLS.reduce((sum, lull) => {
            const rate = Math.sqrt(GRAVITY * Math.hypot(lull.x, lull.z));
            const turn = lull.x * x + lull.z * z - rate * this.time + lull.phase;
            const height = LULL_HEIGHT * Math.sin(turn);
            const steep = LULL_HEIGHT * Math.cos(turn);

            return {
                height: sum.height + height,
                slope_x: sum.slope_x + steep * lull.x,
                slope_z: sum.slope_z + steep * lull.z,
            };
        }, { height: 0, slope_x: 0, slope_z: 0 });
    }

    public get count(): number {
        assert(this.rings.length <= RINGS_MAX, 'the number of rings exceeds the capacity');

        return this.rings.length;
    }

    public get lulls(): readonly number[] {
        return LULLS.flatMap(({ phase, x, z }) => {
            const rate = Math.sqrt(GRAVITY * Math.hypot(x, z));
            const turn = (phase - rate * this.time) % (2 * Math.PI);
            assert(Number.isFinite(turn), 'the phase of the swell is not finite');

            return [x, z, turn, LULL_HEIGHT];
        });
    }

    public get opened(): number {
        const opened = this.wakes.filter(({ open }) => open).length;
        assert(opened <= this.wakes.length, 'the number of open wakes exceeds the total');

        return Math.min(OPEN_MAX, opened);
    }

    public get surge(): number {
        const surge = this.wakes.reduce((sum, wake) => sum + wake.surge, 0);
        assert(Number.isFinite(surge), 'the surge of the water is not finite');

        return surge;
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.time += elapsed;

        for (const ring of this.rings) ring.late += elapsed * Math.sqrt(GRAVITY / ring.size);

        this.rings = this.rings.filter(({ late }) => late < RIPPLES.late_max);

        for (const wake of this.wakes) wake.advance(elapsed);

        this.wakes = this.wakes
            .filter(({ done }) => !done)
            .sort((one, other) => one.since - other.since);
    }

    public pack(): readonly [Float32Array, Float32Array] {
        const looks = new Float32Array(RINGS_MAX * RING_FLOATS);
        const places = new Float32Array(RINGS_MAX * RING_FLOATS);

        for (const [index, { kind, late, size, strength, x, z }] of this.rings.entries()) {
            looks.set([late, kind === 'press' ? 0 : 1, 0, 0], index * RING_FLOATS);
            places.set([x, z, size, strength], index * RING_FLOATS);
        }

        return [places, looks];
    }

    public pack_wakes(): readonly [Float32Array, Float32Array] {
        const heads = new Float32Array(WAKE_MEASURES.wake_total * WAKE_FLOATS);
        const homes = new Float32Array(WAKE_MEASURES.wake_total * WAKE_FLOATS);

        for (const [index, wake] of this.wakes.entries()) {
            const { center, hole, leading, reach, rough, seed } = wake;
            const lobes = [rough * Math.cos(seed), rough * Math.sin(seed)];
            heads.set([...leading, ...lobes], index * WAKE_FLOATS);
            homes.set([...center, hole, reach], index * WAKE_FLOATS);
        }

        return [heads, homes];
    }

    public press(x: number, z: number, strength: number, source: number | null = null): void {
        assert(Number.isFinite(x + z + strength), 'the position or the strength is not finite');
        assert(source === null || source >= 0, 'the stone index is negative');

        this.add({ kind: 'press', size: 0.62, source, strength, x, z });
    }

    public read(x: number, z: number, source: number | null = null): Swell {
        assert(Number.isFinite(x + z), 'the position is not finite');
        assert(source === null || source >= 0, 'the stone index is negative');

        let { height, slope_x, slope_z } = this.lull(x, z);

        for (const ring of this.rings) {
            if (source !== null) {
                if (ring.source === source) continue;
            }

            const [aside, along] = [x - ring.x, z - ring.z];
            const far = Math.hypot(aside, along);
            const ripple = this.ripples.at(ring.kind, far / ring.size, ring.late);
            const steep = ring.strength * ripple.slope / ring.size / Math.max(far, 0.001);
            height += ring.strength * ripple.height;
            slope_x += steep * aside;
            slope_z += steep * along;
        }

        for (const wake of this.wakes) {
            const swell = wake.read(x, z);
            height += swell.height;
            slope_x += swell.slope_x;
            slope_z += swell.slope_z;
        }

        return { height, slope_x, slope_z };
    }

    public reset(): void {
        this.cues.clear();
        this.rings = [];
        this.time = 0;
        this.wakes = [];
        this.woken = 0;
    }

    public ripple(x: number, z: number, size: number, strength: number): void {
        assert(Number.isFinite(x + z + strength), 'the position or the strength is not finite');
        assert(size > 0, 'the size of the ripple is not positive');

        this.add({ kind: 'drop', size, source: null, strength, x, z });
    }

    public wake(spot: Vector): Wake {
        assert(is_vector(spot), 'the position of the wake is not a valid vector');

        this.woken += 1;
        const wake = new Wake(this.spread, spot, this.woken * SEED_STRIDE % (2 * Math.PI));
        this.wakes = [wake, ...this.wakes].slice(0, WAKE_MEASURES.wake_total);

        return wake;
    }
}
