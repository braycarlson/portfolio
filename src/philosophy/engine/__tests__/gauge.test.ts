import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';

import {
    CLOCK_RESERVE,
    find_lasting_price,
    find_price,
    time_drawing,
    type Bench,
    type Price,
} from '../gauge';

const DETAILS = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37]);
const NEAR = 0.15;
const NEAR_SLEEPY = 0.2;
const PICTURES_MOST = 16;
const SLEEP_MS = 120;
const SLEEP_SPEED = 3;
const WAKE_MS = 250;
const WARM_MS_MOST = 920;

const COMPUTERS: readonly Computer[] = Object.freeze([
    { fixed: 0.1, name: 'a fast computer', whole: 0.4 },
    { fixed: 1, name: 'a laptop', whole: 7 },
    { fixed: 2, name: 'an old laptop', whole: 30 },
    { fixed: 6, name: 'a cheap phone', whole: 50 },
    { fixed: 25, name: 'a computer that is slow at any size', whole: 5 },
    { fixed: 10, name: 'a computer that draws without a graphics chip', whole: 200 },
]);

interface Computer {
    readonly fixed: number;
    readonly name: string;
    readonly whole: number;
}

interface Habits {
    readonly first?: number;
    readonly idle?: number;
    readonly sleepy?: boolean;
    readonly tick?: number;
}

class FakeComputer implements Bench {
    public pictures = 0;
    public spent = 0;
    private awake = 0;
    private readonly habits: Habits;
    private readonly price: Price;
    private readonly seen = new Set<number>();

    constructor(price: Price, habits: Habits) {
        assert(price.whole > 0, 'the variable time is not positive');
        assert((habits.idle ?? 0) >= 0, 'the idle time is negative');
        assert((habits.tick ?? 1) > 0, 'the clock resolution is not positive');

        this.habits = habits;
        this.price = price;
    }

    public draw(detail: number): void {
        assert(detail > 0, 'the detail level is not positive');

        const more = this.seen.has(detail) ? 0 : this.habits.first ?? 0;
        this.pictures += 1;
        this.seen.add(detail);

        const slow = this.habits.sleepy ? SLEEP_SPEED + (1 - SLEEP_SPEED) * this.awake : 1;
        const cost = slow * find_cost(this.price, detail);
        this.awake = Math.min(1, this.awake + cost / WAKE_MS);
        this.spent += cost + more;
    }

    public read_clock(): number {
        const { tick } = this.habits;
        const now = tick === undefined ? this.spent : tick * Math.floor(this.spent / tick);
        assert(now <= this.spent, 'the clock is greater than the elapsed time');

        return now;
    }

    public async wait(): Promise<void> {
        const { idle = 0 } = this.habits;
        this.awake = Math.max(0, this.awake - idle / SLEEP_MS);
        this.spent += idle;
    }
}

function find_cost({ fixed, whole }: Price, detail: number): number {
    assert(fixed >= 0, 'the fixed time is negative');
    assert(whole >= 0, 'the variable time is negative');
    assert(detail > 0, 'the detail level is not positive');
    assert(detail <= 1, 'the detail level is greater than 1');

    return fixed + whole * detail ** 2;
}

describe('time_drawing', () => {
    afterEach(() => { mock.restore(); });

    test.each([0.1, 1, 1000 / 60, 100])('approximates the time with ticks of %d ms', (tick) => {
        for (const cost of [0.5, 5, 20, 60]) {
            let now = 1000;
            let queued = 500;
            spyOn(performance, 'now').mockImplementation(() => tick * Math.floor(now / tick));

            function draw(): void {
                queued += cost;
            }

            function finish(): void {
                now += queued;
                queued = 0;
            }

            const times = Array.from({ length: 200 }, () => {
                now += 3.7;

                return time_drawing(draw, finish);
            });

            const least = Math.min(...times);
            expect(least).toBeLessThan(1.2 * cost + 0.2);
            expect(least).toBeGreaterThanOrEqual(cost < tick / 4 ? 0 : cost / 2);
        }
    });
});

describe.each(COMPUTERS)('the measured price of a picture on $name', (computer) => {
    test.each<[string, Habits]>([
        ['without delays', {}],
        ['with an idle time of 5 ms', { idle: 5 }],
        ['with a slower first picture at each size', { first: 40 }],
        ['with a clock resolution of 1 ms', { idle: 1, tick: 1 }],
    ])('find_price predicts the drawing time at each detail level, %s', async (_, habits) => {
        const price = await find_price(new FakeComputer(computer, habits));

        for (const detail of DETAILS) {
            const cost = find_cost(computer, detail);
            const miss = Math.abs(find_cost(price, detail) - cost);
            expect(miss).toBeLessThan(Math.max(NEAR * cost, 3));
        }
    });

    test('find_price draws at most 16 pictures', async () => {
        const bench = new FakeComputer(computer, { idle: 1 });
        await find_price(bench);
        expect(bench.pictures).toBeLessThanOrEqual(PICTURES_MOST);
        expect(bench.spent).toBeLessThan(40 + PICTURES_MOST * find_cost(computer, 0.6));
    });

    test('find_lasting_price adds a reserve of 30 percent under frequency scaling', async () => {
        const habits = { idle: 4, sleepy: true };
        const price = await find_lasting_price(new FakeComputer(computer, habits));

        for (const detail of DETAILS) {
            const cost = CLOCK_RESERVE * find_cost(computer, detail);
            const miss = Math.abs(find_cost(price, detail) - cost);
            expect(miss).toBeLessThan(Math.max(NEAR_SLEEPY * cost, 3));
        }
    });

    test('find_lasting_price needs less than 920 ms more than find_price', async () => {
        const [lasting, plain] = [{ idle: 1 }, { idle: 1 }].map((habits) => (
            new FakeComputer(computer, habits)
        ));

        assert(lasting !== undefined, 'the computer for find_lasting_price is missing');
        assert(plain !== undefined, 'the computer for find_price is missing');
        await find_lasting_price(lasting);
        await find_price(plain);

        expect(lasting.spent - plain.spent).toBeLessThan(WARM_MS_MOST);
    });
});
