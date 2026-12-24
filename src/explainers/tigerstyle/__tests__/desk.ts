import { mix } from '@/explainers/engine/easing';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';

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
        assert(seconds > 0, 'the recording is empty');

        this.duration = seconds;
        this.length = Math.ceil(seconds * RATE);
    }

    public copyToChannel(samples: Float32Array, side: number): void {
        assert(samples.length <= this.length, 'the recording is too short');
        assert(side < this.numberOfChannels, 'there are two sides');
    }

    public getChannelData(side: number): Float32Array {
        assert(side < this.numberOfChannels, 'there are two sides');

        return new Float32Array(this.length);
    }
}

export class FakeParam {
    private readonly changes: Change[];
    private readonly clock: Clock;

    constructor(clock: Clock, value: number) {
        assert(clock.now >= 0, 'the sound has a time');
        assert(Number.isFinite(value), 'a setting has a value');

        this.changes = [{ at: 0, kind: 'set', slow: 0, value }];
        this.clock = clock;
    }

    public get history(): readonly Change[] {
        return this.changes;
    }

    public set value(value: number) {
        assert(Number.isFinite(value), 'a setting has a value');

        this.setValueAtTime(value, this.clock.now);
    }

    public cancelScheduledValues(when: number): void {
        assert(when >= 0, 'the sound has a time');

        const kept = this.changes.filter((change) => change.at < when).length;
        this.changes.length = kept;
    }

    public linearRampToValueAtTime(value: number, when: number): void {
        assert(Number.isFinite(value), 'a setting has a value');
        assert(when >= 0, 'the sound has a time');

        this.add({ at: when, kind: 'line', slow: 0, value });
    }

    public read_at(time: number): number {
        assert(time >= 0, 'the sound has a time');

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
        assert(Number.isFinite(value), 'a setting has a value');
        assert(when >= 0, 'the sound has a time');
        assert(slow > 0, 'a setting moves over some time');

        this.add({ at: when, kind: 'target', slow, value });
    }

    public setValueAtTime(value: number, when: number): void {
        assert(Number.isFinite(value), 'a setting has a value');
        assert(when >= 0, 'the sound has a time');

        this.add({ at: when, kind: 'set', slow: 0, value });
    }

    private add(change: Change): void {
        assert(change.at >= at(this.changes, 0).at, 'the sound has a time');

        const earlier = this.changes.findLastIndex((other) => other.at <= change.at);
        this.changes.splice(earlier + 1, 0, change);
    }
}

export class FakeNode {
    public buffer: FakeBuffer | null = null;
    public fftSize = 0;
    public readonly gain: FakeParam;
    public goals: readonly FakeNode[] = [];
    public readonly numberOfInputs = 1;

    constructor(clock: Clock) {
        assert(clock.now >= 0, 'the sound has a time');

        this.gain = new FakeParam(clock, 1);
    }

    public connect(goal: FakeNode): FakeNode {
        assert(goal !== this, 'a sound goes somewhere else');

        this.goals = [...this.goals, goal];

        return goal;
    }

    public disconnect(): void {
        this.goals = [];
    }

    public getFloatTimeDomainData(samples: Float32Array): void {
        assert(samples.length > 0, 'there is nothing to fill');

        samples.fill(0);
    }

    public list_way(): readonly FakeNode[] {
        const way: FakeNode[] = [this];

        for (let index = 0; index < NODES_MOST; index += 1) {
            const [next] = at(way, index).goals;

            if (!next) break;

            way.push(next);
        }

        assert(way.length <= NODES_MOST, 'a sound never arrives');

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
        assert(clock.now >= 0, 'the sound has a time');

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
        assert(clock.now >= 0, 'the sound has a time');
        assert(typeof begin === 'function', 'nobody writes down what is played');

        super(clock);
        this.begin = begin;
        this.playbackRate = new FakeParam(clock, 1);
    }

    public get ends(): number {
        const whole = this.loop ? Infinity : this.find_when(this.from + this.long);
        assert(whole >= this.begins, 'a sound begins before it ends');

        return Math.min(this.stops, whole);
    }

    public find_when(spot: number): number {
        assert(Number.isFinite(this.begins), 'the recording is not playing');
        assert(!Number.isNaN(spot), 'a recording has places');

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
        assert(!Number.isNaN(found), 'a recording plays forwards');

        return found;
    }

    public start(when: number, from: number, long = Infinity): void {
        assert(when >= 0, 'the sound has a time');
        assert(from >= 0, 'a recording begins at zero');
        assert(long > 0, 'there is nothing to play');

        this.begins = when;
        this.from = from;
        this.long = long;
        this.begin(this);
    }

    public stop(when: number): void {
        assert(when >= 0, 'the sound has a time');
        assert(Number.isFinite(this.begins), 'the recording is not playing');

        this.stops = when;
    }
}

function settle(change: Change, value: number, time: number): number {
    assert(change.at <= time, 'a setting is read after it was made');
    assert(Number.isFinite(value), 'a setting has a value');
    assert(time >= 0, 'the sound has a time');

    if (change.kind !== 'target') return value;

    return mix(change.value, value, Math.exp((change.at - time) / change.slow));
}
