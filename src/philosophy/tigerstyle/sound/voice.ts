import { assert } from '@/assert';
import type { Clip } from './clips';

export interface Entry {
    readonly fade: number;
    readonly from: number;
    readonly level: number;
    readonly loops: boolean;
    readonly until: number;
    readonly when: number;
}

const CUT = 0.09;
const SLACK = 0.005;

export class Voice {
    public ended = false;
    private readonly ends: number;
    private readonly entrance: GainNode;
    private readonly exit: GainNode;
    private rate = 1;
    private read: number;
    private readonly source: AudioBufferSourceNode;
    private spot: number;

    constructor(context: BaseAudioContext, clip: Clip, entry: Entry, goal: AudioNode) {
        assert(context.sampleRate > 0, 'the sample rate is not positive');
        assert(clip.long > clip.lead, 'the clip is not longer than its lead');
        assert(entry.from >= -clip.lead - SLACK, 'the start position is before the clip begins');
        assert(goal.numberOfInputs > 0, 'the destination node has no inputs');

        const { fade, from, level, loops, until, when } = entry;
        const whole = clip.long - clip.lead;
        const last = Math.min(until, whole);
        assert(from < last, 'the start position is not before the end position');

        this.entrance = context.createGain();
        this.exit = context.createGain();
        this.source = context.createBufferSource();
        this.source.buffer = clip.buffer;
        this.source.connect(this.entrance).connect(this.exit).connect(goal);
        this.source.onended = this.finish.bind(this);
        this.ends = loops ? Infinity : when + last - from;
        this.read = when;
        this.spot = from;
        this.enter(level, when, fade);

        const start = clip.from + Math.max(0, clip.lead + from);

        if (loops) {
            this.source.loop = true;
            this.source.loopStart = clip.from;
            this.source.loopEnd = clip.from + clip.long;
            this.source.start(when, start);

            return;
        }

        if (last === whole) {
            this.source.start(when, start, last - from);

            return;
        }

        this.source.start(when, start);
        this.source.stop(this.ends);
        this.exit.gain.setValueAtTime(1, this.ends - CUT);
        this.exit.gain.linearRampToValueAtTime(0, this.ends);
    }

    public read_left(spot: number, now: number): number {
        assert(Number.isFinite(spot), 'the position in the clip is not finite');
        assert(now >= 0, 'the audio time is negative');

        const left = (spot - this.read_spot(now)) / this.rate;
        assert(Number.isFinite(left), 'the remaining time is not finite');

        return left;
    }

    public read_spot(now: number): number {
        assert(Number.isFinite(now), 'the audio time is not finite');

        const spot = this.spot + (now - this.read) * this.rate;
        assert(Number.isFinite(spot), 'the position in the clip is not finite');

        return spot;
    }

    public steer(rate: number, now: number): void {
        assert(rate > 0.9, 'the playback rate is not greater than 0.9');
        assert(rate < 1.1, 'the playback rate is not less than 1.1');
        assert(now >= 0, 'the audio time is negative');

        if (now < this.read) return;
        if (rate === this.rate) return;

        this.spot = this.read_spot(now);
        this.read = now;
        this.rate = rate;
        this.source.playbackRate.setValueAtTime(rate, now);
    }

    public stop(now: number, fade: number): void {
        assert(now >= 0, 'the audio time is negative');
        assert(fade > 0, 'the fade time is not positive');

        if (this.ended) return;
        if (now > this.ends - CUT * 2) return;

        this.exit.gain.cancelScheduledValues(now);
        this.exit.gain.setTargetAtTime(0, now, fade / 4);
        this.source.stop(now + fade * 1.5);
    }

    private enter(level: number, when: number, fade: number): void {
        assert(level >= 0, 'the level is negative');
        assert(when >= 0, 'the start time of the sound is negative');
        assert(fade >= 0, 'the fade time is negative');

        const { gain } = this.entrance;
        gain.setValueAtTime(fade > 0 ? 0 : level, when);

        if (fade > 0) gain.linearRampToValueAtTime(level, when + fade);
    }

    private finish(): void {
        this.ended = true;
        this.source.disconnect();
        this.entrance.disconnect();
        this.exit.disconnect();
    }
}
