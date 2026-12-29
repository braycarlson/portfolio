import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import type { Pair } from '@/philosophy/engine/vector';
import type { Seen } from '../seen';
import { strike, type Strike } from '../strikes';
import { find_rain } from './weather';

const CALLS: Pair = Object.freeze([14, 30] as const);
const FIRST = 6;
const GOLDEN = 0.618034;
const PATIENT = 5;
const QUIET = 2.5;
const THUNDERS: Pair = Object.freeze([7, 11] as const);
const THUNDER_FIRST = 2.6;

export class Calls {
    private counted = 0;
    private next = Infinity;
    private noise = -Infinity;
    private storms = false;

    public follow(seen: Seen, strikes: readonly Strike[]): Strike[] {
        assert(seen.now.time >= seen.now.clock, 'the scene time is less than the step time');
        assert(strikes.length <= seen.moment.sprites.length, 'there are more strikes than sprites');

        const { time } = seen.now;
        const storms = find_rain(seen) === 1;
        const changes = this.next === Infinity || storms !== this.storms;

        if (strikes.length > 0) this.noise = time;

        if (changes) {
            this.next = time + (storms ? THUNDER_FIRST : FIRST);
            this.storms = storms;
        }

        if (time < this.next) return [];
        if (this.waits(time)) return [];

        this.counted = (this.counted + GOLDEN) % 1;
        this.next = time + mix(...storms ? THUNDERS : CALLS, this.counted);

        return [strike(storms ? 'thunder' : 'call', 0)];
    }

    private waits(time: number): boolean {
        assert(time >= this.next, 'the scene time is before the next call');
        assert(PATIENT > QUIET, 'the maximum wait is not longer than the required silence');

        if (this.storms) return false;

        return time - this.noise < QUIET && time - this.next < PATIENT;
    }
}
