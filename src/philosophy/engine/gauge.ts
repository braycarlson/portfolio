import { assert } from '@/assert';

export const CLOCK_RESERVE = 1.3;

const DETAIL_LARGE = 0.6;
const DETAIL_SMALL = 0.3;
const EASY_MS = 8;
const ENOUGH_MS = 36;
const PICTURES_MOST = 4;
const PICTURES_COARSE_MOST = 8;
const TURNS_MOST = 3;
const WARM_MS = 300;
const WARM_PICTURES_MOST = 16;
const WARM_TURNS_MOST = 12;

export interface Price {
    readonly fixed: number;
    readonly whole: number;
}

export interface Bench {
    readonly draw: (detail: number) => void;
    readonly read_clock: () => number;
    readonly wait: () => Promise<void>;
}

export async function find_lasting_price(bench: Bench): Promise<Price> {
    assert(typeof bench.draw === 'function', 'the draw callback is not a function');

    await warm_up(bench);
    const { fixed, whole } = await find_price(bench);
    assert(fixed + whole >= 0, 'the drawing time is negative');

    return { fixed: CLOCK_RESERVE * fixed, whole: CLOCK_RESERVE * whole };
}

export async function find_price(bench: Bench): Promise<Price> {
    assert(typeof bench.draw === 'function', 'the draw callback is not a function');
    assert(typeof bench.wait === 'function', 'the wait callback is not a function');

    const large = await time_picture(bench, DETAIL_LARGE);
    const most = large / DETAIL_LARGE ** 2;

    if (most <= EASY_MS) return { fixed: 0, whole: most };

    const small = await time_picture(bench, DETAIL_SMALL);
    const whole = Math.max(0, large - small) / (DETAIL_LARGE ** 2 - DETAIL_SMALL ** 2);

    return { fixed: Math.max(0, small - whole * DETAIL_SMALL ** 2), whole };
}

export function time_drawing(draw: () => void, finish: () => void): number {
    assert(typeof draw === 'function', 'the draw callback is not a function');
    assert(typeof finish === 'function', 'the finish callback is not a function');

    finish();
    const begun = performance.now();
    let count = 0;
    let spent = 0;

    while (count < PICTURES_COARSE_MOST) {
        draw();
        finish();
        count += 1;
        spent = performance.now() - begun;

        if (spent > 0) break;
    }

    assert(spent >= 0, 'the elapsed time is negative');

    return spent / count;
}

async function time_picture(bench: Bench, detail: number): Promise<number> {
    assert(typeof bench.draw === 'function', 'the draw callback is not a function');
    assert(detail > 0, 'the detail level is not positive');
    assert(detail < 1, 'the detail level is not less than 1');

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

    assert(price >= 0, 'the drawing time is negative');

    return price;
}

async function time_run(bench: Bench, detail: number, count: number): Promise<number> {
    assert(typeof bench.wait === 'function', 'the wait callback is not a function');
    assert(detail > 0, 'the detail level is not positive');
    assert(count >= 0, 'the number of pictures is negative');
    assert(count <= WARM_PICTURES_MOST, 'the number of pictures exceeds the limit');

    const begun = bench.read_clock();

    for (let picture = 0; picture < count; picture += 1) bench.draw(detail);

    await bench.wait();

    const spent = bench.read_clock() - begun;
    assert(spent >= 0, 'the elapsed time is negative');

    return spent;
}

async function warm_up(bench: Bench): Promise<void> {
    assert(typeof bench.draw === 'function', 'the draw callback is not a function');
    assert(typeof bench.read_clock === 'function', 'the clock callback is not a function');

    const begun = bench.read_clock();
    let count = 2;

    for (let turn = 0; turn < WARM_TURNS_MOST; turn += 1) {
        await time_run(bench, DETAIL_SMALL, count);

        if (bench.read_clock() - begun >= WARM_MS) return;

        count = Math.min(WARM_PICTURES_MOST, 2 * count);
    }
}
