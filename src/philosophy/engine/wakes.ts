import { assert } from '@/assert';
import { read_ring, type RingCurves } from './curves';
import { clamp, mix, smooth } from './easing';
import { GRAVITY, MEASURES } from './measures';
import { at, is_vector, subtract, type Pair, type Vector } from './vector';

const COLUMNS = 256;
const DRAG_BASE = 0.28;
const DRAG_SHORT = 0.16;
const FADE_SECONDS = 2;
const FAR_MAX = 28;
const FLOAT_REACH = MEASURES.stone_half / Math.sqrt(3);
const LEAD_MAX = 0.45;
const LEAD_NEAR = 0.5;
const LEAD_SHARE = 0.55;
const LIFE_SECONDS = 7;
const LIP_WIDE = 0.16;
const OPEN_SECONDS = 0.9;
const PACE_LONGEST = 9;
const PARTS = 2;
const REACH_FIRST = 6;
const REACH_KEPT = 0.6;
const ROUGH_MOST = 0.3;
const ROUGH_NEAR = 3;
const ROUGH_SECONDS = 0.5;
const ROUGH_WIDE = 0.6;
const SLICES = 16;
const SOFTNESS = 0.4;
const SPURT_PACE = 3;
const WAKES_MAX = 12;
const WAVES = 90;
const WAVE_MAX = 9;

const WAVE_STRIDE = WAVE_MAX / WAVES;

const FLOAT_SPOTS = Object.freeze([
    [-FLOAT_REACH, -FLOAT_REACH],
    [-FLOAT_REACH, FLOAT_REACH],
    [FLOAT_REACH, -FLOAT_REACH],
    [FLOAT_REACH, FLOAT_REACH],
] as const);

export const WAKE_CURVE_REACH = WAVE_MAX * FAR_MAX;

export const WAKE_MEASURES = Object.freeze({
    wake_apart: 1.7,
    wake_close: 0.9,
    wake_columns: COLUMNS,
    wake_far: FAR_MAX,
    wake_lip: LIP_WIDE,
    wake_near: LEAD_NEAR,
    wake_rough: ROUGH_NEAR,
    wake_total: WAKES_MAX,
});

export interface Spread {
    readonly heights: Float32Array;
    readonly slopes: Float32Array;
}

export interface Swell {
    readonly height: number;
    readonly slope_x: number;
    readonly slope_z: number;
}

function fade_at(far: number, reach: number): Pair {
    assert(far >= 0, 'the distance is negative');
    assert(reach > 0, 'the reach of the waves is not positive');

    const wide = (1 - REACH_KEPT) * reach;
    const share = clamp((far - REACH_KEPT * reach) / wide, 0, 1);

    return [1 - smooth(0, 1, share), -6 * share * (1 - share) / wide];
}

function far_of(column: number): number {
    assert(column < COLUMNS, 'the column index is out of range');

    return FAR_MAX * (column / (COLUMNS - 1)) ** 2;
}

function slice_of(depth: number, size: number): number {
    assert(Number.isFinite(depth), 'the depth of the slice is not finite');
    assert(size > 0, 'the size of the wader is not positive');

    return Math.PI * Math.max(0, size ** 2 - depth ** 2);
}

export function create_spread(curves: RingCurves): Spread {
    assert(curves.heights.length > 0, 'the list of wave heights is empty');

    const heights = new Float32Array(COLUMNS * WAVES);
    const slopes = new Float32Array(COLUMNS * WAVES);

    for (let place = 0; place < heights.length; place += 1) {
        const wave = WAVE_STRIDE * (place % WAVES + 0.5);
        const far = far_of(Math.floor(place / WAVES));
        const share = Math.exp(-((wave * SOFTNESS) ** 2) / 4) * wave * WAVE_STRIDE;
        const [height, slope] = read_ring(curves, wave * far);
        heights[place] = share * height;
        slopes[place] = share * wave * slope;
    }

    return { heights, slopes };
}

export class Wake {
    private clock = 0;
    private late = 0;
    private lead: Pair = [0, 0];
    private pace = 0;
    private readonly spread: Spread;
    private spurted = false;
    private readonly swings = new Float64Array(WAVES * 2);
    private widest = 0;

    public center: Pair;
    public force = 0;
    public hole = 0;
    public readonly profile = new Float32Array(COLUMNS * PARTS);
    public readonly seed: number;
    public spurt = 0;
    public surge = 0;

    constructor(spread: Spread, [x, y, z]: Vector, seed: number) {
        assert(spread.heights.length === COLUMNS * WAVES, 'the length of the spread is incorrect');
        assert(is_vector([x, y, z]), 'the position of the wake is not a valid vector');
        assert(Number.isFinite(seed), 'the seed of the wake is not finite');

        this.center = [x, z];
        this.seed = seed;
        this.spread = spread;
    }

    private push(from: number, to: number, size: number): void {
        assert(Number.isFinite(from + to), 'the start or the end depth is not finite');
        assert(size > 0, 'the size of the wader is not positive');

        const low = Math.max(0, Math.min(from, to) - size);
        const high = Math.max(from, to) + size;

        if (high <= low) return;

        const thick = (high - low) / SLICES;

        for (let slice = 0; slice < SLICES; slice += 1) {
            const depth = low + (slice + 0.5) * thick;
            const moved = thick * (slice_of(depth - to, size) - slice_of(depth - from, size));
            const fading = Math.exp(-WAVE_STRIDE * depth);
            let left = moved / (2 * Math.PI) * Math.sqrt(fading);

            for (let place = 0; place < this.swings.length; place += 2) {
                this.swings[place] = at(this.swings, place) + left;
                left *= fading;
            }
        }
    }

    private rise(pace: number): void {
        assert(Number.isFinite(pace), 'the speed of the water level is not finite');

        const peaks = this.hole === 0 && pace < this.pace && this.pace > SPURT_PACE;
        this.spurt = peaks && !this.spurted ? this.pace : 0;
        this.spurted = this.hole === 0 && (this.spurted || peaks);
        this.pace = pace;
    }

    private spill(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { profile, reach, spread, swings } = this;
        const shown = 1 - smooth(LIFE_SECONDS - FADE_SECONDS, LIFE_SECONDS, this.clock);
        const before = profile[0] ?? 0;
        this.surge = 0;

        for (let column = 0; column < COLUMNS; column += 1) {
            const far = far_of(column);
            const [kept, steep] = fade_at(far, reach);
            let height = 0;
            let slope = 0;

            if (far < reach) {
                for (let wave = 0; wave < WAVES; wave += 1) {
                    const place = column * WAVES + wave;
                    const swing = shown * (swings[wave * 2] ?? 0);
                    height += swing * (spread.heights[place] ?? 0);
                    slope += swing * (spread.slopes[place] ?? 0);
                }
            }

            profile[column * PARTS] = height * kept;
            profile[column * PARTS + 1] = slope * kept + height * steep;
            this.surge = Math.max(this.surge, height * kept);
        }

        this.surge *= 1 + LEAD_MAX + this.rough;

        if (elapsed > 0) this.rise(((profile[0] ?? 0) - before) / elapsed);
    }

    private swing(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { swings } = this;

        for (let place = 0; place < swings.length; place += 2) {
            const wave = WAVE_STRIDE * (place / 2 + 0.5);
            const left = Math.exp(-(DRAG_BASE + DRAG_SHORT * wave) * Math.min(1, wave) * elapsed);
            const turn = Math.sqrt(GRAVITY * wave) * elapsed;
            const [up, on] = [at(swings, place), at(swings, place + 1)];
            const [near, far] = [left * Math.cos(turn), left * Math.sin(turn)];
            swings[place] = up * near - on * far;
            swings[place + 1] = up * far + on * near;
        }
    }

    public get done(): boolean {
        return this.clock >= LIFE_SECONDS;
    }

    public get leading(): Pair {
        return this.lead;
    }

    public get open(): boolean {
        return this.clock < OPEN_SECONDS;
    }

    public get reach(): number {
        const reach = Math.min(FAR_MAX, REACH_FIRST + PACE_LONGEST * this.late);
        assert(reach > 0, 'the reach of the waves is not positive');

        return reach;
    }

    public get rough(): number {
        const broken = smooth(0, ROUGH_WIDE, this.widest);
        const rough = ROUGH_MOST * broken * (1 - smooth(0, ROUGH_SECONDS, this.clock));
        assert(rough >= 0, 'the roughness is negative');

        return rough;
    }

    public get since(): number {
        return this.clock;
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.clock = this.hole > 0 ? 0 : this.clock + elapsed;
        this.late += elapsed;
        this.swing(elapsed);
        this.spill(elapsed);
    }

    public follow(from: Vector, to: Vector, size: number): void {
        assert(is_vector(from, to), 'the start or the end position is not a valid vector');
        assert(size > 0, 'the size of the wader is not positive');

        this.push(-from[1], -to[1], size);

        const [x, fall, z] = subtract(to, from);
        const drawn = clamp(2 + to[1] / size, 0, 1);
        this.center = [this.center[0] + x * drawn, this.center[1] + z * drawn];
        this.hole = Math.sqrt(Math.max(0, size ** 2 - to[1] ** 2));
        this.widest = Math.max(this.widest, this.hole);

        const flat = Math.hypot(x, z);

        if (this.hole === 0) return;
        if (flat === 0) return;

        const lead = Math.min(LEAD_MAX, LEAD_SHARE * flat / Math.hypot(flat, fall));
        this.lead = [lead * x / flat, lead * z / flat];
    }

    public height_at(x: number, z: number): number {
        assert(Number.isFinite(x + z), 'the position is not finite');

        const [aside, along] = [x - this.center[0], z - this.center[1]];
        const far = Math.hypot(aside, along);

        if (far < this.hole) return 0;

        const home = Math.sqrt(far ** 2 - this.hole ** 2);

        if (home >= FAR_MAX) return 0;

        const column = Math.sqrt(home / FAR_MAX) * (COLUMNS - 1);
        const left = Math.min(Math.floor(column), COLUMNS - 2);
        const low = at(this.profile, left * PARTS);
        const even = mix(low, at(this.profile, (left + 1) * PARTS), column - left);
        const ahead = this.lead[0] * aside + this.lead[1] * along;
        const height = even * (1 + ahead / Math.hypot(far, LEAD_NEAR));
        assert(Number.isFinite(height), 'the water height is not finite');

        return height;
    }

    public read(x: number, z: number): Swell {
        assert(Number.isFinite(x + z), 'the position is not finite');

        let height = 0;
        let slope_x = 0;
        let slope_z = 0;

        for (const [aside, along] of FLOAT_SPOTS) {
            const level = this.height_at(x + aside, z + along) / FLOAT_SPOTS.length;
            height += level;
            slope_x += level * aside / FLOAT_REACH ** 2;
            slope_z += level * along / FLOAT_REACH ** 2;
        }

        return { height, slope_x, slope_z };
    }
}
