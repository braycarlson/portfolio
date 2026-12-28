import { assert } from '@/assert';
import type { Price } from '@/philosophy/engine/pace';

const DETAIL_LARGE = 0.6;
const DETAIL_SMALL = 0.3;
const EASY_MS = 8;
const ENOUGH_MS = 36;
const PICTURES_MOST = 4;
const TURNS_MOST = 3;

export interface Bench {
    readonly draw: (detail: number) => void;
    readonly read_clock: () => number;
    readonly wait: () => Promise<void>;
}

export async function find_price(bench: Bench): Promise<Price> {
    assert(typeof bench.draw === 'function', 'there is nothing to draw');
    assert(typeof bench.wait === 'function', 'nobody knows when a picture is done');

    const large = await time_picture(bench, DETAIL_LARGE);
    const most = large / DETAIL_LARGE ** 2;

    if (most <= EASY_MS) return { fixed: 0, whole: most };

    const small = await time_picture(bench, DETAIL_SMALL);
    const whole = Math.max(0, large - small) / (DETAIL_LARGE ** 2 - DETAIL_SMALL ** 2);

    return { fixed: Math.max(0, small - whole * DETAIL_SMALL ** 2), whole };
}

async function time_picture(bench: Bench, detail: number): Promise<number> {
    assert(typeof bench.draw === 'function', 'there is nothing to draw');
    assert(detail > 0, 'the picture has no detail');
    assert(detail < 1, 'a whole picture takes too long to try');

    await time_run(bench, detail, 1);
    const idle = await time_run(bench, detail, 0);
    let count = 1;
    let price = 0;

    for (let turn = 0; turn < TURNS_MOST; turn += 1) {
        const spent = Math.max(0, await time_run(bench, detail, count) - idle);
        price = spent / count;

        if (spent >= ENOUGH_MS) break;
        if (count === PICTURES_MOST) break;

        count = Math.min(PICTURES_MOST, Math.max(count + 1, Math.ceil(ENOUGH_MS / (price + 1))));
    }

    assert(price >= 0, 'a picture was done before it was begun');

    return price;
}

async function time_run(bench: Bench, detail: number, count: number): Promise<number> {
    assert(typeof bench.wait === 'function', 'nobody knows when a picture is done');
    assert(detail > 0, 'the picture has no detail');
    assert(count >= 0, 'the pictures are counted');
    assert(count <= PICTURES_MOST, 'there are too many pictures to try');

    const begun = bench.read_clock();

    for (let picture = 0; picture < count; picture += 1) bench.draw(detail);

    await bench.wait();

    const spent = bench.read_clock() - begun;
    assert(spent >= 0, 'the clock ran backwards');

    return spent;
}
