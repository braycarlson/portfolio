import { assert } from '@/assert';
import { at } from './vector';
import { clamp } from './easing';

const BEHIND_ENOUGH = 1.8;
const DOUBT_MIN = 4000;
const EVEN_SHARE = 1.55;
const FRAMES_MIN = 5;
const FRAME_MILLISECONDS = 1000 / 60;
const FRAME_SLOW_MILLISECONDS = 19;
const HELPED_SHARE = 0.93;
const INTERVAL_MAX = 42;
const INTERVAL_MIN = 4;
const LADDER = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.3, 0.25, 0.21]);
const LADDER_STEP = 1.38;
const LATE_ENOUGH = 4;
const LATE_SHARE = 0.45;
const LATE_SHARE_MEAN = 0.1;
const LEVELS_AT_ONCE = 3;
const LEVEL_FAST = 2;
const LEVEL_PLAIN = 7;
const LOST_SHARE = 0.11;
const ON_TIME_SHARE = 1.01;
const PATIENCE_MAX = 240_000;
const PATIENCE_MIN = 2000;
const RESPITE_MIN = 60_000;
const RETREAT_MILLISECONDS_MAX = 2100;
const RETREAT_MILLISECONDS_MIN = 400;
const RETREAT_SHARE = 0.87;
const RETREAT_SHARE_EARLY = 0.8;
const ROOM_SHARE = 0.9;
const SAMPLE_MILLISECONDS = 700;
const STALL_FRAMES_MAX = 2;
const STALL_MILLISECONDS = 4000;
const STRAIN_MAX = 0.06;
const TRIES_MAX = 2;
const WARM_FRAMES = 6;
const WARM_FRAMES_RISING = 3;
const WARM_FRAMES_WORK = 3;
const WORTH_SHARE = 1.25;

export interface Price {
    readonly fixed: number;
    readonly whole: number;
}

interface Retreat {
    readonly frames: number;
    readonly level: number;
    readonly mean: number;
    readonly spent: number;
}

interface Trial {
    readonly level: number;
    readonly mean: number;
    readonly rising: boolean;
    readonly tries: number;
}

interface Sample {
    readonly lost: number;
    readonly low: number;
    readonly mean: number;
    readonly spent: number;
}

export class Pace {
    private calm = 0;
    private doubt = DOUBT_MIN;
    private readonly handheld: boolean;
    private interval = FRAME_MILLISECONDS;
    private is_measured = false;
    private readonly last: number;
    private level = 0;
    private patience = PATIENCE_MIN;
    private quickest = Infinity;
    private refused = 0;
    private relaxed = false;
    private respite = RESPITE_MIN;
    private retreat: Retreat | null = null;
    private spent = 0;
    private stalls: number[] = [];
    private strain = 0;
    private readonly top: number;
    private trial: Trial | null = null;
    private warm = WARM_FRAMES;

    constructor(top: number, handheld: boolean) {
        assert(top > 0, 'the picture has no detail');
        assert(typeof handheld === 'boolean', 'the device is held in a hand or it is not');

        this.handheld = handheld;
        this.last = handheld ? LADDER.length - 1 : LEVEL_PLAIN;
        this.top = top;
    }

    private get goal(): number {
        return this.relaxed ? Math.max(this.interval, FRAME_MILLISECONDS) : this.interval;
    }

    private confirm(mean: number): void {
        assert(mean > 0, 'a frame takes time');

        const { trial } = this;

        if (!this.handheld) return;
        if (!trial) return;
        if (trial.rising) return;
        if (mean < trial.mean * HELPED_SHARE) this.trial = null;
    }

    private count_lost(stalls: readonly number[]): number {
        assert(stalls.length > 0, 'there is no frame to judge');
        assert(this.goal > 0, 'a frame takes time');

        const goal = Math.max(this.goal, FRAME_MILLISECONDS);
        const most = STALL_FRAMES_MAX;
        const frames = stalls.reduce((sum, stall) => sum + Math.min(stall / goal, most), 0);
        const lost = Math.max(0, frames - stalls.length);
        assert(lost <= stalls.length, 'a late frame cost more than one other');

        return lost;
    }

    private find_last(lost: number): number {
        assert(lost >= 0, 'no frame is ever won');
        assert(lost <= 1, 'more frames are lost than there are');

        if (this.goal < FRAME_MILLISECONDS * HELPED_SHARE) return LEVEL_FAST;
        if (this.level > LEVEL_PLAIN) return this.last;

        return lost < LOST_SHARE ? LEVEL_PLAIN : this.last;
    }

    private find_limit(mean: number, coarse: boolean): number {
        assert(mean > 0, 'a frame takes time');

        const slack = (coarse ? LATE_SHARE_MEAN : LATE_SHARE) * this.interval;
        const quick = this.handheld ? mean <= ON_TIME_SHARE * this.goal : false;
        const limit = quick ? EVEN_SHARE * this.goal : this.goal + slack;
        assert(limit > this.goal, 'a frame that is on time is not late');

        return limit;
    }

    private is_hopeless(): boolean {
        assert(this.goal > 0, 'a frame takes time');

        const { goal, interval, stalls } = this;
        assert(stalls.length > 0, 'there is no frame to judge');

        if (!this.is_measured) return false;
        if (stalls.includes(0)) return false;

        const late = stalls.filter((stall) => stall > goal + LATE_SHARE * interval).length;

        if (late < LATE_ENOUGH) return false;
        if (!this.handheld) return late >= stalls.length / 2;
        if (this.level < LEVEL_PLAIN) return this.count_lost(stalls) >= BEHIND_ENOUGH;
        if (!this.trial?.rising) return false;

        return this.count_lost(stalls) >= BEHIND_ENOUGH;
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
        this.quickest = Math.min(this.quickest, low);

        if (this.reconsider(stalls.length, spent)) return;

        const limit = this.find_limit(mean, coarse);
        const tardy = stalls.filter((stall) => (coarse ? mean : stall) > limit).length;
        const lost = this.handheld ? this.count_lost(stalls) : 0;
        const late = Math.max(1, tardy, Math.floor(lost)) - 1;
        this.refused = Math.max(0, this.refused - spent);
        this.strain = this.strain / 2 + late / stalls.length;

        const sample = { lost: lost / stalls.length, low, mean, spent };
        this.confirm(mean);

        if (late === 0) {
            this.raise(sample);
        } else if (this.strain > STRAIN_MAX) {
            this.lower(sample);
        } else {
            this.calm = 0;
        }
    }

    private lower({ lost, low, mean }: Sample): void {
        assert(lost >= 0, 'no frame is ever won');
        assert(low > 0, 'the quickest frames took no time');
        assert(mean > 0, 'a frame takes time');

        const { trial } = this;
        this.calm = 0;

        if (trial?.rising) {
            this.patience = Math.min(PATIENCE_MAX, this.patience * 2);
            this.settle(trial.level);

            return;
        }

        if (this.refused > 0) return;

        const helped = trial === null || mean < trial.mean * HELPED_SHARE;
        const start = helped ? { level: this.level, mean, tries: 0 } : trial;

        if (mean > FRAME_SLOW_MILLISECONDS) this.relaxed = true;

        const last = this.find_last(lost);
        const left = helped ? 1 : TRIES_MAX - start.tries;

        if (Math.min(left, last - this.level) > 0) {
            const excess = Math.log(mean / this.goal) / Math.log(LADDER_STEP);
            const down = clamp(Math.round(excess), 1, LEVELS_AT_ONCE);
            this.settle(Math.min(last, this.level + down));
            this.trial = { ...start, rising: false, tries: start.tries + 1 };
        } else if (!helped) {
            const { level } = this;
            this.interval = low < INTERVAL_MAX ? low : this.interval;
            this.refuse();
            this.settle(start.level);
            this.retreat = { frames: 0, level, mean, spent: 0 };
        } else if (last === LEVEL_FAST) {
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

    private reconsider(frames: number, spent: number): boolean {
        assert(frames > 0, 'there is no frame to judge');
        assert(spent > 0, 'the frames took no time');

        const { retreat } = this;

        if (!retreat) return false;

        const since = { frames: retreat.frames + frames, spent: retreat.spent + spent };
        const is_over = since.spent >= RETREAT_MILLISECONDS_MAX;
        const share = is_over ? RETREAT_SHARE : RETREAT_SHARE_EARLY;
        this.retreat = is_over ? null : { ...retreat, ...since };

        if (since.spent < RETREAT_MILLISECONDS_MIN) return false;
        if (retreat.mean >= share * since.spent / since.frames) return false;

        this.refused = 0;
        this.settle(retreat.level);

        return true;
    }

    private refuse(): void {
        if (this.handheld) {
            this.refused = this.doubt;
            this.doubt = Math.min(PATIENCE_MAX, this.doubt * 2);
        } else {
            this.refused = this.respite;
            this.respite = Math.min(PATIENCE_MAX, this.respite * 2);
        }

        assert(this.refused > 0, 'nothing was refused');
    }

    private settle(level: number): void {
        assert(level >= 0, 'the picture can not be sharper than sharp');
        assert(level <= this.last, 'the picture can not lose more detail');

        this.calm = 0;
        this.level = level;
        this.retreat = null;
        this.strain = 0;
        this.trial = null;
        this.warm = WARM_FRAMES;
    }

    public get detail(): number {
        const detail = this.top * at(LADDER, this.level);
        assert(detail > 0, 'the picture has no detail');

        return detail;
    }

    public change(): void {
        assert(this.level <= this.last, 'the picture can not lose more detail');

        this.forget();

        if (!this.is_measured) return;

        this.patience = Math.max(PATIENCE_MIN, this.patience / 2);

        if (this.level === 0) return;
        if (this.level < LEVEL_PLAIN) this.settle(this.level + 1);
    }

    public expect({ fixed, whole }: Price): void {
        assert(fixed >= 0, 'a picture is never made before it is begun');
        assert(whole >= 0, 'a sharper picture is never made sooner');

        const prices = LADDER.map((detail) => fixed + whole * detail ** 2);
        const dear = at(prices, LEVEL_PLAIN) > FRAME_SLOW_MILLISECONDS;
        const least = at(prices, dear ? this.last : LEVEL_PLAIN);
        const room = FRAME_MILLISECONDS * ROOM_SHARE;
        const most = least <= room ? room : least * WORTH_SHARE;
        this.settle(prices.findIndex((price) => price <= most));
        this.is_measured = true;
        this.relaxed = this.level > 0;
    }

    public forget(): void {
        assert(this.quickest > 0, 'the quickest frames took no time');

        this.rest();
        this.interval = Math.max(INTERVAL_MIN, Math.min(this.interval, this.quickest));
        this.refused = 0;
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
        if (!this.is_measured) this.patience = PATIENCE_MIN;

        this.spent = 0;
        this.stalls = [];
        this.settle(this.level);
    }

    public skip(): void {
        assert(this.warm <= WARM_FRAMES, 'the frames that do not count have no end');

        this.warm = Math.max(this.warm, WARM_FRAMES_WORK);
    }
}
