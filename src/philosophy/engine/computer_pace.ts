import { assert } from '@/assert';
import { at } from './vector';
import type { Price } from './gauge';

const CAUTION_MAX = 64_000;
const CHEAPER_SHARE = 0.9;
const CLEARED_SHARE = 1.25;
const EASY_MILLISECONDS = 10;
const EASY_SHARE = 0.25;
const EXPECTED_MIN = 15;
const FRAMES_MIN = 5;
const FRAME_MILLISECONDS = 1000 / 60;
const HELPED_SHARE = 0.35;
const INTERVAL_MAX = 42;
const INTERVAL_MIN = 4;
const LADDER = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37, 0.3]);
const LEVEL_LAST = LADDER.length - 1;
const LOST_MIN = 3;
const PATIENCE_MAX = 16_000;
const PATIENCE_MIN = 2000;
const REFUSED_MILLISECONDS = 5000;
const RESPITE_MAX = 240_000;
const RESPITE_MIN = 30_000;
const ROOM_MILLISECONDS = 15.5;
const ROUNDS_MILLISECONDS_MAX = 100;
const ROUNDS_MOST = 4;
const SAMPLES_LATE = 2;
const SAMPLE_MILLISECONDS = 700;
const STALL_MILLISECONDS = 4000;
const TRIAL_MILLISECONDS_MAX = 2800;
const WARM_FRAMES = 6;
const WARM_FRAMES_WORK = 3;
const WORTH_SHARE = 1.25;

interface Tally {
    readonly frames: number;
    readonly lost: number;
}

interface Sample extends Tally {
    readonly low: number;
    readonly mean: number;
    readonly spent: number;
}

interface Trial extends Tally {
    readonly before: number;
    readonly level: number;
    readonly price: number;
    readonly spent: number;
}

const TALLY_EMPTY: Tally = Object.freeze({ frames: 0, lost: 0 });

function count_lost(stalls: readonly number[], goal: number): number {
    assert(stalls.length > 0, 'the list of stall times is empty');
    assert(goal > 0, 'the target frame time is not positive');

    const spent = stalls.reduce((sum, stall) => sum + stall, 0);
    const lost = Math.max(0, (spent - Math.max(...stalls)) / goal - (stalls.length - 1));
    assert(Number.isFinite(lost), 'the number of lost frames is not finite');

    return lost;
}

function find_level({ fixed, whole }: Price, room: number): number {
    assert(fixed >= 0, 'the fixed time is negative');
    assert(whole >= 0, 'the variable time is negative');
    assert(room > 0, 'the time budget is not positive');

    const prices = LADDER.map((detail) => fixed + whole * detail ** 2);
    const most = Math.max(room, WORTH_SHARE * at(prices, LEVEL_LAST));
    const level = prices.findIndex((price) => price <= most);
    assert(level >= 0, 'no detail level has a drawing time within the limit');

    return level;
}

function sum_up(stalls: readonly number[], goal: number): Sample {
    assert(stalls.length >= FRAMES_MIN, 'the sample has too few frames');
    assert(goal > 0, 'the target frame time is not positive');

    const sorted = [...stalls].sort((left, right) => left - right);
    const frames = stalls.length;
    const spent = stalls.reduce((sum, stall) => sum + stall, 0);
    const mean = spent / frames;
    const quick = at(sorted, Math.floor(frames / 5));

    return { frames, lost: count_lost(stalls, goal), low: quick === 0 ? mean : quick, mean, spent };
}

export class ComputerPace {
    private asked = false;
    private blamed = 0;
    private calm = 0;
    private caution = PATIENCE_MIN;
    private cleared = 0;
    private guarded = 0;
    private interval = FRAME_MILLISECONDS;
    private late = 0;
    private level = 0;
    private patience = PATIENCE_MIN;
    private quickest = Infinity;
    private refused = 0;
    private respite = RESPITE_MIN;
    private sharpened = false;
    private spent = 0;
    private stalls: number[] = [];
    private tally = TALLY_EMPTY;
    private readonly time: () => number;
    private readonly top: number;
    private trial: Trial | null = null;
    private warm = WARM_FRAMES;

    constructor(top: number, time: () => number) {
        assert(top > 0, 'the maximum detail level is not positive');
        assert(typeof time === 'function', 'the timing callback is not a function');

        this.time = time;
        this.top = top;
    }

    private get goal(): number {
        return Math.max(this.interval, FRAME_MILLISECONDS);
    }

    private back_off(): number {
        const { respite } = this;
        this.respite = Math.min(RESPITE_MAX, 2 * respite);
        assert(respite <= this.respite, 'the new backoff time is less than the previous one');

        return respite;
    }

    private examine({ low, mean }: Sample): boolean {
        assert(low > 0, 'the frame time of the fast frames is not positive');
        assert(mean > 0, 'the mean frame time is not positive');

        if (this.level === LEVEL_LAST) return false;
        if (this.asked) if (this.refused > 0) return false;

        const easy = Math.max(EASY_MILLISECONDS, EASY_SHARE * mean);
        const price = this.measure(this.level);
        this.asked = true;

        if (price > easy) {
            if (price <= this.goal) return this.test(price);
            if (this.soften(price)) return true;
        }

        this.refuse(price > easy ? this.back_off() : REFUSED_MILLISECONDS, low);

        return false;
    }

    private judge(sample: Sample): void {
        assert(sample.frames >= FRAMES_MIN, 'the sample has too few frames');
        assert(sample.spent > 0, 'the elapsed time of the sample is not positive');

        const { frames, lost, low, spent } = sample;
        this.guarded = Math.max(0, this.guarded - spent);
        this.interval = Math.max(INTERVAL_MIN, Math.min(this.interval, low));
        this.quickest = Math.min(this.quickest, low);
        this.refused = Math.max(0, this.refused - spent);

        if (this.trial) {
            this.weigh(this.trial, sample);

            return;
        }

        const { frames: before, lost: missed } = lost < LOST_MIN ? TALLY_EMPTY : this.tally;
        this.late = lost < LOST_MIN ? 0 : this.late + 1;
        this.tally = { frames: before + frames, lost: missed + lost };

        if (this.late > 0) if (this.examine(sample)) return;

        this.sharpen(spent);
    }

    private measure(level: number): number {
        assert(level >= 0, 'the level is negative');
        assert(level <= LEVEL_LAST, 'the level is greater than the last level');

        const kept = this.level;
        let price = Infinity;
        let spent = 0;
        this.level = level;

        for (let round = 0; round < ROUNDS_MOST; round += 1) {
            const now = this.time();
            price = Math.min(price, now);

            if (price <= EASY_MILLISECONDS) break;
            if (spent >= ROUNDS_MILLISECONDS_MAX) break;

            spent += now;
        }

        this.level = kept;
        assert(price >= 0, 'the drawing time is negative');

        return price;
    }

    private refuse(span: number, low: number): void {
        assert(span > 0, 'the backoff time is not positive');
        assert(low > 0, 'the frame time of the fast frames is not positive');

        this.interval = low < INTERVAL_MAX ? low : this.interval;
        this.refused = Math.max(this.refused, span);
    }

    private settle(level: number): void {
        assert(level >= 0, 'the level is negative');
        assert(level <= LEVEL_LAST, 'the level is greater than the last level');

        this.calm = 0;
        this.late = 0;
        this.level = level;
        this.patience = this.caution;
        this.tally = TALLY_EMPTY;
        this.trial = null;
        this.warm = WARM_FRAMES;
    }

    private sharpen(spent: number): void {
        assert(spent > 0, 'the elapsed time is not positive');
        assert(this.trial === null, 'a trial is still running');

        if (this.level === 0) return;

        this.calm += spent;

        if (this.calm < this.patience) return;

        const { blamed, guarded, level, patience } = this;
        const most = guarded > 0 ? CHEAPER_SHARE * blamed : ROOM_MILLISECONDS;
        const whole = this.time() / at(LADDER, level) ** 2;
        const next = find_level({ fixed: 0, whole }, Math.min(most, ROOM_MILLISECONDS));

        if (next < level) {
            this.settle(next);
            this.sharpened = true;
        } else {
            this.calm = 0;
            this.patience = Math.max(this.caution, Math.min(2 * patience, PATIENCE_MAX));
        }
    }

    private soften(price: number): boolean {
        assert(price > this.goal, 'the drawing time does not exceed the target frame time');
        assert(this.level < LEVEL_LAST, 'the level is already the last level');

        const { level } = this;
        const area = at(LADDER, level) ** 2;
        const guess = find_level({ fixed: 0, whole: price / area }, ROOM_MILLISECONDS);
        const small = Math.max(level + 1, guess);
        const less = this.measure(small);
        const whole = Math.max(0, price - less) / (area - at(LADDER, small) ** 2);
        const fixed = Math.max(0, price - whole * area);
        const next = find_level({ fixed, whole }, ROOM_MILLISECONDS);

        if (next <= level) return false;

        if (this.sharpened) this.caution = Math.min(CAUTION_MAX, 2 * this.caution);

        this.sharpened = false;
        this.settle(next);

        return true;
    }

    private test(price: number): boolean {
        assert(price > 0, 'the drawing time is not positive');
        assert(this.trial === null, 'a trial is still running');

        if (this.late < SAMPLES_LATE) return false;
        if (this.refused > 0) if (price <= CLEARED_SHARE * this.cleared) return false;

        const { level, tally: { frames, lost } } = this;
        this.settle(level + 1);
        this.trial = { ...TALLY_EMPTY, before: lost / frames, level, price, spent: 0 };

        return true;
    }

    private weigh(trial: Trial, sample: Sample): void {
        assert(trial.level < this.level, 'the level is not greater than before the trial');
        assert(sample.spent > 0, 'the elapsed time of the sample is not positive');

        const frames = trial.frames + sample.frames;
        const lost = trial.lost + sample.lost;
        const spent = trial.spent + sample.spent;
        const expected = trial.before * frames;

        if (expected < EXPECTED_MIN) {
            if (spent < TRIAL_MILLISECONDS_MAX) {
                this.trial = { ...trial, frames, lost, spent };

                return;
            }
        }

        const respite = this.back_off();
        this.trial = null;

        if (lost <= HELPED_SHARE * expected) {
            this.blamed = trial.price;
            this.guarded = respite;
        } else {
            this.cleared = trial.price;
            this.settle(trial.level);
            this.refuse(respite, sample.low);
        }
    }

    public get detail(): number {
        const detail = this.top * at(LADDER, this.level);
        assert(detail > 0, 'the detail level is not positive');

        return detail;
    }

    public change(): void {
        assert(this.quickest > 0, 'the shortest frame time is not positive');

        this.rest();
        this.asked = false;

        if (this.sharpened) this.caution = Math.max(PATIENCE_MIN, this.caution / 2);

        this.sharpened = false;
        this.interval = Math.max(INTERVAL_MIN, Math.min(this.interval, this.quickest));
        this.patience = 0;
    }

    public note(stall: number): void {
        assert(stall >= 0, 'the stall time is negative');

        if (this.warm > 0) {
            this.warm -= 1 + Math.floor(stall / 500);

            return;
        }

        if (stall > STALL_MILLISECONDS) return;

        this.stalls.push(stall);
        this.spent += stall;

        if (this.stalls.length < FRAMES_MIN) return;

        const { goal, stalls } = this;

        if (this.spent < SAMPLE_MILLISECONDS) {
            if (this.asked) return;
            if (count_lost(stalls, goal) < LOST_MIN) return;
        }

        this.spent = 0;
        this.stalls = [];
        this.judge(sum_up(stalls, goal));
    }

    public rest(): void {
        this.spent = 0;
        this.stalls = [];
        this.settle(this.level);
    }

    public skip(): void {
        assert(this.warm <= WARM_FRAMES, 'the number of warmup frames exceeds the limit');

        this.warm = Math.max(this.warm, WARM_FRAMES_WORK);
    }
}
