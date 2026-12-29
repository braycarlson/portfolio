import { assert } from '@/assert';
import type { Moment } from './cue';

export class StillClock {
    private id = '';
    private since = 0;
    private started = 0;
    private step = 0;
    private world = 0;

    public read(id: string, step: number, spent: number): Moment {
        assert(id.length > 0, 'the page id is empty');
        assert(step >= 0, 'the step index is negative');
        assert(spent >= 0, 'the elapsed time is negative');

        const stays = id === this.id;
        const waits = stays && step === this.step;
        this.id = id;
        this.since = waits ? this.since + spent : 0;
        this.started = stays ? this.started + spent : 0;
        this.step = step;
        this.world += spent;

        return {
            clock: this.since,
            id,
            leaving: false,
            since: this.since,
            started: this.started,
            step,
            still: true,
            world: this.world,
        };
    }
}
