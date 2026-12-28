import { assert } from '@/assert';
import { at } from './vector';
import { clamp } from './easing';

const FRAMES_MIN = 5;
const FRAME_MILLISECONDS = 1000 / 60;
const FRAME_SLOW_MILLISECONDS = 19;
const HELPED_SHARE = 0.93;
const INTERVAL_MAX = 42;
const INTERVAL_MIN = 4;
const LADDER = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.3]);
const LADDER_STEP = 1.38;
const LATE_ENOUGH = 4;
const LATE_SHARE = 0.45;
const LATE_SHARE_MEAN = 0.1;
const LEVELS_AT_ONCE = 3;
const LEVEL_FAST = 2;
const PATIENCE_MAX = 240_000;
const PATIENCE_MIN = 2000;
const RESPITE_MIN = 60_000;
const ROOM_SHARE = 0.9;
const SAMPLE_MILLISECONDS = 700;
const STALL_MILLISECONDS = 4000;
const STRAIN_MAX = 0.06;
const TRIES_MAX = 2;
const WARM_FRAMES = 6;
const WARM_FRAMES_RISING = 3;
const WORTH_SHARE = 1.25;

export interface Price {
    readonly fixed: number;
    readonly whole: number;
}

interface Trial {
    readonly level: number;
    readonly mean: number;
    readonly rising: boolean;
    readonly tries: number;
}

interface Sample {
    readonly low: number;
    readonly mean: number;
    readonly spent: number;
}

export class Pace {
    private calm = 0;
    private interval = FRAME_MILLISECONDS;
    private is_measured = false;
    private level = 0;
    private patience = PATIENCE_MIN;
    private refused = 0;
    private relaxed = false;
    private respite = RESPITE_MIN;
    private spent = 0;
    private stalls: number[] = [];
    private strain = 0;
    private readonly top: number;
    private trial: Trial | null = null;
    private warm = WARM_FRAMES;

    constructor(top: number) {
        assert(top > 0, 'the picture has no detail');

        this.top = top;
    }

    private get goal(): number {
        return this.relaxed ? Math.max(this.interval, FRAME_MILLISECONDS) : this.interval;
    }

    private is_hopeless(): boolean {
        assert(this.goal > 0, 'a frame takes time');

        const { stalls } = this;
        assert(stalls.length > 0, 'there is no frame to judge');

        if (!this.is_measured) return false;
        if (stalls.includes(0)) return false;

        const limit = this.goal + LATE_SHARE * this.interval;
        const late = stalls.filter((stall) => stall > limit).length;

        return late >= Math.max(LATE_ENOUGH, stalls.length / 2);
    }

    private judge(stalls: readonly number[], spent: number): void {
        assert(stalls.length >= FRAMES_MIN, 'there are too few frames to judge');
        assert(spent > 0, 'the frames took no time');

        const mean = spent / stalls.length;
        const sorted = [...stalls].sort((left, right) => left - right);
        const quick = at(sorted, Math.floor(sorted.length / 5));
        const coarse = quick === 0;
        const low = coarse ? mean : quick;
        this.interval = Math.max(INTERVAL_MIN, Math.min(this.interval, low));

        const limit = this.goal + (coarse ? LATE_SHARE_MEAN : LATE_SHARE) * this.interval;
        const tardy = stalls.filter((stall) => (coarse ? mean : stall) > limit);
        const late = Math.max(0, tardy.length - 1);
        this.refused = Math.max(0, this.refused - spent);
        this.strain = this.strain / 2 + late / stalls.length;

        const sample = { low, mean, spent };

        if (late === 0) {
            this.raise(sample);
        } else if (this.strain > STRAIN_MAX) {
            this.lower(sample);
        } else {
            this.calm = 0;
        }
    }

    private lower({ low, mean }: Sample): void {
        assert(low > 0, 'the quickest frames took no time');
        assert(mean > 0, 'a frame takes time');

        const { trial } = this;
        this.calm = 0;

        if (this.refused > 0) return;

        if (trial?.rising) {
            this.patience = Math.min(PATIENCE_MAX, this.patience * 2);
            this.settle(trial.level);

            return;
        }

        const helped = trial === null || mean < trial.mean * HELPED_SHARE;
        const start = helped ? { level: this.level, mean, tries: 0 } : trial;

        if (mean > FRAME_SLOW_MILLISECONDS) this.relaxed = true;

        const fast = this.goal < FRAME_MILLISECONDS * HELPED_SHARE;
        const last = fast ? LEVEL_FAST : LADDER.length - 1;
        const left = helped ? 1 : TRIES_MAX - start.tries;

        if (Math.min(left, last - this.level) > 0) {
            const excess = Math.log(mean / this.goal) / Math.log(LADDER_STEP);
            const down = clamp(Math.round(excess), 1, LEVELS_AT_ONCE);
            this.settle(Math.min(last, this.level + down));
            this.trial = { ...start, rising: false, tries: start.tries + 1 };
        } else if (!helped) {
            this.interval = low < INTERVAL_MAX ? low : this.interval;
            this.refuse();
            this.settle(start.level);
        } else if (fast) {
            this.relaxed = true;
            this.settle(0);
        } else {
            this.strain = 0;
        }
    }

    private raise({ mean, spent }: Sample): void {
        assert(mean > 0, 'a frame takes time');
        assert(spent > 0, 'the frames took no time');

        this.calm += spent;

        if (this.trial) {
            if (this.trial.rising) this.patience = Math.max(PATIENCE_MIN, this.patience / 2);

            this.trial = null;
        }

        if (this.level > 0) {
            if (this.calm < this.patience) return;

            const { level } = this;
            this.settle(level - 1);
            this.trial = { level, mean, rising: true, tries: 0 };

            if (this.is_measured) this.warm = WARM_FRAMES_RISING;
        } else if (this.relaxed) {
            if (this.calm < this.respite) return;

            this.calm = 0;
            this.relaxed = false;
            this.respite = Math.min(PATIENCE_MAX, this.respite * 2);
        } else {
            this.calm = 0;
        }
    }

    private refuse(): void {
        this.refused = this.respite;
        this.respite = Math.min(PATIENCE_MAX, this.respite * 2);
        assert(this.refused > 0, 'nothing was refused');
    }

    private settle(level: number): void {
        assert(level >= 0, 'the picture can not be sharper than sharp');
        assert(level < LADDER.length, 'the picture can not lose more detail');

        this.calm = 0;
        this.level = level;
        this.strain = 0;
        this.trial = null;
        this.warm = WARM_FRAMES;
    }

    public get detail(): number {
        const detail = this.top * at(LADDER, this.level);
        assert(detail > 0, 'the picture has no detail');

        return detail;
    }

    public expect({ fixed, whole }: Price): void {
        assert(fixed >= 0, 'a picture is never made before it is begun');
        assert(whole >= 0, 'a sharper picture is never made sooner');

        const prices = LADDER.map((detail) => fixed + whole * detail ** 2);
        const least = at(prices, prices.length - 1);
        const room = FRAME_MILLISECONDS * ROOM_SHARE;
        const most = least <= room ? room : least * WORTH_SHARE;
        this.settle(prices.findIndex((price) => price <= most));
        this.is_measured = true;
        this.relaxed = this.level > 0;
    }

    public note(stall: number): void {
        assert(stall >= 0, 'a frame takes time');

        if (this.warm > 0) {
            this.warm -= 1 + Math.floor(stall / 500);

            return;
        }

        if (stall > STALL_MILLISECONDS) return;

        this.stalls.push(stall);
        this.spent += stall;

        if (this.stalls.length < FRAMES_MIN) return;

        if (this.spent < SAMPLE_MILLISECONDS) {
            if (!this.is_hopeless()) return;
        }

        const { spent, stalls } = this;
        this.spent = 0;
        this.stalls = [];
        this.judge(stalls, spent);
    }

    public rest(): void {
        this.patience = PATIENCE_MIN;
        this.spent = 0;
        this.stalls = [];
        this.settle(this.level);
    }
}
