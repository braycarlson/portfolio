import { assert } from '@/assert';

const COUNTED_SECONDS_MAX = 1;
const FREE_SECONDS = 1.5;
const HOLD_SECONDS_MAX = 8;
const STALL_SECONDS = 0.05;

export class Warmup {
    private costly: boolean;
    private readonly first: number;
    private left: number;
    private spent = 0;

    constructor(left: number, costly: boolean) {
        assert(left >= 0, 'the number of remaining kits is negative');

        this.costly = costly;
        this.first = left;
        this.left = left;
    }

    public get free(): boolean {
        return !this.costly;
    }

    public get over(): boolean {
        if (this.left === 0) return true;

        const unsure = this.left === this.first;
        const patient = this.costly || unsure;

        return this.spent >= (patient ? HOLD_SECONDS_MAX : FREE_SECONDS);
    }

    public note(seconds: number, left: number): void {
        assert(seconds >= 0, 'the number of seconds is negative');
        assert(left <= this.left, 'the number of remaining kits increases');

        if (seconds > STALL_SECONDS) this.costly = true;

        this.left = left;
        this.spent += Math.min(seconds, COUNTED_SECONDS_MAX);
    }
}
