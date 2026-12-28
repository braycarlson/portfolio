import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import type { Price } from '@/philosophy/engine/pace';
import { find_price, type Bench } from '../engine/gauge';

const DETAILS = Object.freeze([1, 0.85, 0.72, 0.61, 0.52, 0.44, 0.37]);
const NEAR = 0.15;
const PICTURES_MOST = 16;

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
    readonly tick?: number;
}

class FakeComputer implements Bench {
    public pictures = 0;
    public spent = 0;
    private readonly habits: Habits;
    private readonly price: Price;
    private readonly seen = new Set<number>();

    constructor(price: Price, habits: Habits) {
        assert(price.whole > 0, 'a picture is never free');
        assert((habits.idle ?? 0) >= 0, 'an answer takes time');
        assert((habits.tick ?? 1) > 0, 'the clock ticks forwards');

        this.habits = habits;
        this.price = price;
    }

    public draw(detail: number): void {
        assert(detail > 0, 'the picture has no detail');

        const more = this.seen.has(detail) ? 0 : this.habits.first ?? 0;
        this.pictures += 1;
        this.seen.add(detail);
        this.spent += find_cost(this.price, detail) + more;
    }

    public read_clock(): number {
        const { tick } = this.habits;
        const now = tick === undefined ? this.spent : tick * Math.floor(this.spent / tick);
        assert(now <= this.spent, 'the clock runs ahead');

        return now;
    }

    public async wait(): Promise<void> {
        this.spent += this.habits.idle ?? 0;
    }
}

function find_cost({ fixed, whole }: Price, detail: number): number {
    assert(fixed >= 0, 'a picture is never done before it is begun');
    assert(whole >= 0, 'a sharper picture is never done sooner');
    assert(detail > 0, 'the picture has no detail');
    assert(detail <= 1, 'the picture has more detail than the screen');

    return fixed + whole * detail ** 2;
}

describe.each(COMPUTERS)('what a picture costs on $name', (computer) => {
    test.each<[string, Habits]>([
        ['alone', {}],
        ['when an answer takes a while', { idle: 5 }],
        ['when the first picture of a size takes longer', { first: 40 }],
        ['when the clock ticks once in a millisecond', { idle: 1, tick: 1 }],
    ])('is known before it is shown, %s', async (_, habits) => {
        const price = await find_price(new FakeComputer(computer, habits));

        for (const detail of DETAILS) {
            const cost = find_cost(computer, detail);
            const miss = Math.abs(find_cost(price, detail) - cost);
            expect(miss).toBeLessThan(Math.max(NEAR * cost, 3));
        }
    });

    test('is found out with a few pictures', async () => {
        const bench = new FakeComputer(computer, { idle: 1 });
        await find_price(bench);
        expect(bench.pictures).toBeLessThanOrEqual(PICTURES_MOST);
        expect(bench.spent).toBeLessThan(40 + PICTURES_MOST * find_cost(computer, 0.6));
    });
});
