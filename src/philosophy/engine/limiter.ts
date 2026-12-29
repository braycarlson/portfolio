import { assert } from '@/assert';
import { wait_for_frame } from './frame';

const SKIPPED_MAX = 8;
const SPACING_MILLISECONDS_MIN = 9.7;

export class FrameLimiter {
    private last = -Infinity;
    private readonly spacing: number;

    constructor(handheld: boolean) {
        assert(typeof handheld === 'boolean', 'the handheld flag is not a boolean');

        this.spacing = handheld ? SPACING_MILLISECONDS_MIN : 0;
    }

    public async wait(): Promise<number> {
        let now = await wait_for_frame();

        for (let skipped = 0; skipped < SKIPPED_MAX; skipped += 1) {
            if (now - this.last >= this.spacing) break;

            now = await wait_for_frame();
        }

        assert(Number.isFinite(now), 'the timestamp of the frame is not finite');
        this.last = now;

        return now;
    }
}
