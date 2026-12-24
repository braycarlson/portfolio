import { assert } from '@/utils/assert';
import type { Moment } from './cue';

export class StillClock {
    private id = '';
    private since = 0;
    private started = 0;
    private step = 0;
    private world = 0;

    public read(id: string, step: number, spent: number): Moment {
        assert(id.length > 0, 'a page has a name');
        assert(step >= 0, 'the steps are counted from zero');
        assert(spent >= 0, 'time ran backwards');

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
