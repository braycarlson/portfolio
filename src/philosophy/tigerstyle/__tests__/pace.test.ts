import { afterEach, beforeEach, describe, expect, test, vi } from 'bun:test';
import { Pace } from '../engine/pace';

describe('the pace of the work', () => {
    beforeEach(() => {
        vi.stubGlobal('requestAnimationFrame', (frame: () => void) => setTimeout(frame, 1));
    });

    afterEach(() => { vi.unstubAllGlobals(); });

    test('tells once that there was work', async () => {
        const pace = new Pace();
        const before = pace.take_work();
        await pace.run(() => 1);

        expect(before).toBe(false);
        expect(pace.take_work()).toBe(true);
        expect(pace.take_work()).toBe(false);
    });

    test('tells nothing of work that has not begun', async () => {
        const pace = new Pace();
        const made = pace.run(() => 2);

        const before = pace.take_work();
        const result = await made;

        expect(before).toBe(false);
        expect(result).toBe(2);
        expect(pace.take_work()).toBe(true);
    });
});
