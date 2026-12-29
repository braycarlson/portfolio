import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';

const NODES_MOST = 12;
const RATE = 48000;

interface Change {
    readonly at: number;
    readonly kind: 'line' | 'set' | 'target';
    readonly slow: number;
    readonly value: number;
}

export interface Clock {
    readonly now: number;
}

export class FakeBuffer {
    public readonly duration: number;
    public readonly length: number;
    public readonly numberOfChannels = 2;
    public readonly sampleRate = RATE;

    constructor(seconds: number) {
        assert(seconds > 0, 'the duration of the buffer is not positive');

        this.duration = seconds;
        this.length = Math.ceil(seconds * RATE);
    }

    public copyToChannel(samples: Float32Array, side: number): void {
        assert(samples.length <= this.length, 'the list of samples is longer than the buffer');
        assert(side < this.numberOfChannels, 'the channel index is out of range');
    }

    public getChannelData(side: number): Float32Array {
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        return new Float32Array(this.length);
    }
}

export class FakeParam {
    private readonly changes: Change[];
    private readonly clock: Clock;

    constructor(clock: Clock, value: number) {
        assert(clock.now >= 0, 'the audio time is negative');
        assert(Number.isFinite(value), 'the value is not finite');

        this.changes = [{ at: 0, kind: 'set', slow: 0, value }];
        this.clock = clock;
    }

    public get history(): readonly Change[] {
        return this.changes;
    }

    public set value(value: number) {
        assert(Number.isFinite(value), 'the value is not finite');

        this.setValueAtTime(value, this.clock.now);
    }

    public cancelScheduledValues(when: number): void {
        assert(when >= 0, 'the start time of the sound is negative');

        const kept = this.changes.filter((change) => change.at < when).length;
        this.changes.length = kept;
    }

    public linearRampToValueAtTime(value: number, when: number): void {
        assert(Number.isFinite(value), 'the value is not finite');
        assert(when >= 0, 'the start time of the sound is negative');

        this.add({ at: when, kind: 'line', slow: 0, value });
    }

    public read_at(time: number): number {
        assert(time >= 0, 'the time is negative');

        let last = at(this.changes, 0);
        let { value } = last;

        for (const change of this.changes) {
            if (change.at > time) {
                if (change.kind !== 'line') break;

                return mix(value, change.value, (time - last.at) / (change.at - last.at));
            }

            value = change.kind === 'target' ? settle(last, value, change.at) : change.value;
            last = change;
        }

        return settle(last, value, time);
    }

    public setTargetAtTime(value: number, when: number, slow: number): void {
        assert(Number.isFinite(value), 'the value is not finite');
        assert(when >= 0, 'the start time of the sound is negative');
        assert(slow > 0, 'the time constant is not positive');

        this.add({ at: when, kind: 'target', slow, value });
    }

    public setValueAtTime(value: number, when: number): void {
        assert(Number.isFinite(value), 'the value is not finite');
        assert(when >= 0, 'the start time of the sound is negative');

        this.add({ at: when, kind: 'set', slow: 0, value });
    }

    private add(change: Change): void {
        assert(change.at >= at(this.changes, 0).at, 'the change is before the first change');

        const earlier = this.changes.findLastIndex((other) => other.at <= change.at);
        this.changes.splice(earlier + 1, 0, change);
    }
}

export class FakeNode {
    public buffer: FakeBuffer | null = null;
    public readonly gain: FakeParam;
    public goals: readonly FakeNode[] = [];
    public readonly numberOfInputs = 1;

    constructor(clock: Clock) {
        assert(clock.now >= 0, 'the audio time is negative');

        this.gain = new FakeParam(clock, 1);
    }

    public connect(goal: FakeNode): FakeNode {
        assert(goal !== this, 'the source and the destination are the same node');

        this.goals = [...this.goals, goal];

        return goal;
    }

    public disconnect(): void {
        this.goals = [];
    }

    public list_way(): readonly FakeNode[] {
        const way: FakeNode[] = [this];

        for (let index = 0; index < NODES_MOST; index += 1) {
            const [next] = at(way, index).goals;

            if (!next) break;

            way.push(next);
        }

        assert(way.length <= NODES_MOST, 'the path has more than 12 nodes');

        return way;
    }
}

export class FakeGuard extends FakeNode {
    public readonly attack: FakeParam;
    public readonly knee: FakeParam;
    public readonly ratio: FakeParam;
    public readonly release: FakeParam;
    public readonly threshold: FakeParam;

    constructor(clock: Clock) {
        assert(clock.now >= 0, 'the audio time is negative');

        super(clock);
        this.attack = new FakeParam(clock, 0);
        this.knee = new FakeParam(clock, 0);
        this.ratio = new FakeParam(clock, 0);
        this.release = new FakeParam(clock, 0);
        this.threshold = new FakeParam(clock, 0);
    }
}

export class FakeSource extends FakeNode {
    public begins = Infinity;
    public from = 0;
    public loop = false;
    public loopEnd = 0;
    public loopStart = 0;
    public onended: (() => void) | null = null;
    public readonly playbackRate: FakeParam;
    public stops = Infinity;
    private readonly begin: (source: FakeSource) => void;
    private long = Infinity;

    constructor(clock: Clock, begin: (source: FakeSource) => void) {
        assert(clock.now >= 0, 'the audio time is negative');
        assert(typeof begin === 'function', 'the begin callback is not a function');

        super(clock);
        this.begin = begin;
        this.playbackRate = new FakeParam(clock, 1);
    }

    public get ends(): number {
        const whole = this.loop ? Infinity : this.find_when(this.from + this.long);
        assert(whole >= this.begins, 'the end of the sound is before its start');

        return Math.min(this.stops, whole);
    }

    public find_when(spot: number): number {
        assert(Number.isFinite(this.begins), 'the start time of the source is not finite');
        assert(!Number.isNaN(spot), 'the position in the recording is not a number');

        let place = this.from;
        let rate = 1;
        let when = this.begins;

        for (const change of this.playbackRate.history) {
            const next = place + Math.max(0, change.at - when) * rate;

            if (next > spot) break;

            place = next;
            rate = change.value;
            when = Math.max(when, change.at);
        }

        const found = when + (spot - place) / rate;
        assert(!Number.isNaN(found), 'the computed time is not a number');

        return found;
    }

    public start(when: number, from: number, long = Infinity): void {
        assert(when >= 0, 'the start time of the sound is negative');
        assert(from >= 0, 'the start offset is negative');
        assert(long > 0, 'the duration is not positive');

        this.begins = when;
        this.from = from;
        this.long = long;
        this.begin(this);
    }

    public stop(when: number): void {
        assert(when >= 0, 'the start time of the sound is negative');
        assert(Number.isFinite(this.begins), 'the start time of the source is not finite');

        this.stops = when;
    }
}

function settle(change: Change, value: number, time: number): number {
    assert(change.at <= time, 'the read time is before the change');
    assert(Number.isFinite(value), 'the value is not finite');
    assert(time >= 0, 'the time is negative');

    if (change.kind !== 'target') return value;

    return mix(change.value, value, Math.exp((change.at - time) / change.slow));
}
