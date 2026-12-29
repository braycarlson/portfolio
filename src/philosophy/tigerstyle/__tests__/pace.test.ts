import { afterEach, beforeEach, describe, expect, test, vi } from 'bun:test';
import { Pace } from '../engine/pace';

describe('Pace', () => {
    beforeEach(() => {
        vi.stubGlobal('requestAnimationFrame', (frame: () => void) => setTimeout(frame, 1));
    });

    afterEach(() => { vi.unstubAllGlobals(); });

    test('take_work returns true once after work has run', async () => {
        const pace = new Pace();
        const before = pace.take_work();
        await pace.run(() => 1);

        expect(before).toBe(false);
        expect(pace.take_work()).toBe(true);
        expect(pace.take_work()).toBe(false);
    });

    test('take_work returns false before the work starts', async () => {
        const pace = new Pace();
        const made = pace.run(() => 2);

        const before = pace.take_work();
        const result = await made;

        expect(before).toBe(false);
        expect(result).toBe(2);
        expect(pace.take_work()).toBe(true);
    });
});
