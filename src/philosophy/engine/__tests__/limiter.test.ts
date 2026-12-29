import { afterEach, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { FrameLimiter } from '../limiter';
import { create_random } from '../random';

const JITTER_MILLISECONDS = 1.2;
const PICTURES = 240;

const SCREENS = Object.freeze([
    { every: 1, rate: 30 },
    { every: 1, rate: 48 },
    { every: 1, rate: 60 },
    { every: 1, rate: 90 },
    { every: 2, rate: 120 },
    { every: 2, rate: 144 },
    { every: 2, rate: 165 },
    { every: 3, rate: 240 },
]);

type Frame = (now: number) => void;

class FakeScreen {
    public refreshes = 0;
    private readonly random = create_random(3);
    private readonly refresh: number;
    private readonly shaky: number;

    constructor(rate: number, shaky: number) {
        assert(rate > 0, 'the refresh rate is not positive');
        assert(shaky >= 0, 'the jitter is negative');

        this.refresh = 1000 / rate;
        this.shaky = shaky;
        vi.stubGlobal('requestAnimationFrame', this.request.bind(this));
    }

    private request(frame: Frame): number {
        assert(typeof frame === 'function', 'the frame callback is not a function');

        this.refreshes += 1;
        const now = this.refreshes * this.refresh + this.shaky * (this.random() - 0.5);
        queueMicrotask(() => { frame(now); });

        return this.refreshes;
    }
}

async function watch(limiter: FrameLimiter, pictures: number): Promise<readonly number[]> {
    assert(limiter instanceof FrameLimiter, 'the limiter is not a FrameLimiter');
    assert(pictures > 1, 'the number of pictures is less than 2');

    const times: number[] = [];

    for (let count = 0; count < pictures; count += 1) times.push(await limiter.wait());

    assert(times.length === pictures, 'the numbers of times and pictures differ');

    return times;
}

describe('FrameLimiter', () => {
    afterEach(close_browser);

    test.each(SCREENS)('a phone with $rate Hz draws at even intervals', async ({ every, rate }) => {
        for (const shaky of [0, JITTER_MILLISECONDS]) {
            const screen = new FakeScreen(rate, shaky);
            await watch(new FrameLimiter(true), PICTURES);
            expect(screen.refreshes).toBe(1 + every * (PICTURES - 1));
        }
    });

    test.each(SCREENS)('a computer with $rate Hz draws on each refresh', async ({ rate }) => {
        const screen = new FakeScreen(rate, JITTER_MILLISECONDS);
        await watch(new FrameLimiter(false), PICTURES);

        expect(screen.refreshes).toBe(PICTURES);
    });

    test('wait resolves even if the timestamp does not change', async () => {
        vi.stubGlobal('requestAnimationFrame', (frame: Frame) => {
            queueMicrotask(() => { frame(5); });

            return 1;
        });

        const times = await watch(new FrameLimiter(true), 3);

        expect(times).toEqual([5, 5, 5]);
    });
});
