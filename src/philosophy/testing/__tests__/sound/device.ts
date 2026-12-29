import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { find_clip, find_reel, type Reel } from './files';

const LOUD = 0.5;
const NODES_MOST = 12;
const RATE = 48000;
const SIDES = 2;

interface Change {
    readonly at: number;
    readonly slow: number;
    readonly value: number;
}

interface Clock {
    readonly currentTime: number;
}

export interface Played {
    readonly asked: number;
    readonly name: string;
    readonly pack: string;
    readonly source: FakeSource;
    readonly way: readonly FakeNode[];
}

export class FakeBuffer {
    public readonly duration: number;
    public readonly length: number;
    public readonly numberOfChannels = SIDES;
    public readonly reel: Reel | null;
    public readonly sampleRate = RATE;
    private readonly sides = new Map<number, Float32Array>();

    constructor(seconds: number, reel: Reel | null = null) {
        assert(seconds > 0, 'the duration is not positive');
        assert(reel === null || reel.long === seconds, 'the reel has a different duration');

        this.duration = seconds;
        this.length = Math.ceil(seconds * RATE);
        this.reel = reel;
    }

    public copyFromChannel(samples: Float32Array, side: number, first = 0): void {
        assert(first >= 0, 'the start offset is negative');
        assert(first + samples.length <= this.length, 'the end of the range is out of bounds');
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        samples.set(this.getChannelData(side).subarray(first, first + samples.length));
    }

    public copyToChannel(samples: Float32Array, side: number): void {
        assert(samples.length <= this.length, 'the list of samples is longer than the buffer');
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        this.sides.set(side, samples.slice());
    }

    public getChannelData(side: number): Float32Array {
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        return this.sides.get(side) ?? new Float32Array(this.length).fill(LOUD);
    }
}

export class FakeParam {
    private readonly changes: Change[];
    private readonly clock: Clock;

    constructor(clock: Clock, value: number) {
        assert(clock.currentTime >= 0, 'the audio time is negative');
        assert(Number.isFinite(value), 'the value is not finite');

        this.changes = [{ at: 0, slow: 0, value }];
        this.clock = clock;
    }

    public get value(): number {
        const value = this.read_at(this.clock.currentTime);
        assert(Number.isFinite(value), 'the value is not finite');

        return value;
    }

    public set value(value: number) {
        assert(Number.isFinite(value), 'the value is not finite');

        this.setValueAtTime(value, this.clock.currentTime);
    }

    public cancelScheduledValues(when: number): void {
        assert(when >= 0, 'the start time of the sound is negative');

        const value = this.read_at(when);
        const kept = this.changes.filter((change) => change.at < when);
        this.changes.splice(0, this.changes.length, ...kept, { at: when, slow: 0, value });
    }

    public read_at(time: number): number {
        assert(time >= 0, 'the time is negative');

        let { at: since, slow, value: goal } = at(this.changes, 0);
        let value = goal;

        for (const change of this.changes) {
            if (change.at > time) break;

            value = change.slow > 0 ? settle(value, goal, change.at - since, slow) : change.value;
            goal = change.value;
            since = change.at;
            slow = change.slow;
        }

        return settle(value, goal, time - since, slow);
    }

    public setTargetAtTime(value: number, when: number, slow: number): void {
        assert(Number.isFinite(value), 'the value is not finite');
        assert(when >= 0, 'the start time of the sound is negative');
        assert(slow > 0, 'the time constant is not positive');

        this.changes.push({ at: when, slow, value });
    }

    public setValueAtTime(value: number, when: number): void {
        assert(Number.isFinite(value), 'the value is not finite');
        assert(when >= 0, 'the start time of the sound is negative');

        this.changes.push({ at: when, slow: 0, value });
    }
}

export class FakeNode {
    public readonly attack: FakeParam;
    public buffer: FakeBuffer | null = null;
    public readonly gain: FakeParam;
    public goals: readonly FakeNode[] = [];
    public readonly knee: FakeParam;
    public normalize = true;
    public readonly pan: FakeParam;
    public readonly ratio: FakeParam;
    public readonly release: FakeParam;
    public readonly threshold: FakeParam;

    constructor(clock: Clock) {
        assert(clock.currentTime >= 0, 'the audio time is negative');

        this.attack = new FakeParam(clock, 0);
        this.gain = new FakeParam(clock, 1);
        this.knee = new FakeParam(clock, 0);
        this.pan = new FakeParam(clock, 0);
        this.ratio = new FakeParam(clock, 1);
        this.release = new FakeParam(clock, 0);
        this.threshold = new FakeParam(clock, 0);
    }

    public connect(goal: FakeNode): FakeNode {
        assert(goal !== this, 'the destination is the same node');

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

        assert(way.length <= NODES_MOST, 'the number of nodes exceeds the limit');

        return way;
    }
}

export class FakeSource extends FakeNode {
    public begins = Infinity;
    public from = 0;
    public long = Infinity;
    public loop = false;
    public loopEnd = 0;
    public loopStart = 0;
    public onended: (() => void) | null = null;
    public readonly playbackRate: FakeParam;
    public stops = Infinity;
    private readonly begin: (source: FakeSource) => void;
    private readonly clock: Clock;

    constructor(clock: Clock, begin: (source: FakeSource) => void) {
        assert(clock.currentTime >= 0, 'the audio time is negative');
        assert(typeof begin === 'function', 'the begin callback is not a function');

        super(clock);
        this.begin = begin;
        this.clock = clock;
        this.playbackRate = new FakeParam(clock, 1);
    }

    public get ends(): number {
        const whole = this.loop ? Infinity : this.begins + this.long / this.playbackRate.value;
        assert(whole >= this.begins, 'the end of the sound is before its start');

        return Math.min(this.stops, whole);
    }

    public start(when: number, from: number, long = Infinity): void {
        assert(when >= 0, 'the start time of the sound is negative');
        assert(from >= 0, 'the start offset is negative');
        assert(long > 0, 'the duration is not positive');

        this.begins = Math.max(when, this.clock.currentTime);
        this.from = from;
        this.long = long;
        this.begin(this);
    }

    public stop(when = 0): void {
        assert(when >= 0, 'the start time of the sound is negative');
        assert(Number.isFinite(this.begins), 'the start time is not finite');

        this.stops = Math.max(when, this.clock.currentTime);
    }
}

export class FakeContext {
    public currentTime = 0;
    public readonly destination: FakeNode;
    public readonly halls: FakeNode[] = [];
    public readonly played: Played[] = [];
    public readonly sampleRate = RATE;
    public state: AudioContextState = 'suspended';
    private playing: readonly FakeSource[] = [];

    constructor() {
        this.destination = new FakeNode(this);
    }

    public advance(seconds: number): void {
        assert(seconds >= 0, 'the number of seconds is negative');

        if (this.state !== 'running') return;

        this.currentTime += seconds;

        const over = this.playing.filter(({ ends }) => ends <= this.currentTime);
        this.playing = this.playing.filter((source) => !over.includes(source));

        for (const { onended } of over) onended?.();
    }

    public close(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

        this.state = 'closed';

        return Promise.resolve();
    }

    public createBuffer(sides: number, length: number, rate: number): FakeBuffer {
        assert(sides === SIDES, 'the number of channels is not 2');
        assert(length > 0, 'the number of samples is not positive');
        assert(rate > 0, 'the sample rate is not positive');

        return new FakeBuffer(length / rate);
    }

    public createBufferSource(): FakeSource {
        return new FakeSource(this, (source) => {
            const reel = source.buffer?.reel ?? null;
            assert(reel !== null, 'the buffer has no reel');

            const { name, pack } = find_clip(reel, source.from);
            const [asked, way] = [this.currentTime, source.list_way()];
            this.playing = [...this.playing, source];
            this.played.push({ asked, name, pack, source, way });
        });
    }

    public createConvolver(): FakeNode {
        const hall = new FakeNode(this);
        this.halls.push(hall);

        return hall;
    }

    public createDynamicsCompressor(): FakeNode {
        return new FakeNode(this);
    }

    public createGain(): FakeNode {
        return new FakeNode(this);
    }

    public createStereoPanner(): FakeNode {
        return new FakeNode(this);
    }

    public decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
        assert(bytes.byteLength > 0, 'the audio data is empty');

        const reel = find_reel(bytes);

        return Promise.resolve(new FakeBuffer(reel.long, reel));
    }

    public list_playing(): readonly FakeSource[] {
        const playing = this.playing.filter(({ stops }) => stops > this.currentTime);
        assert(playing.every(({ begins }) => Number.isFinite(begins)), 'a source was not started');

        return playing;
    }

    public resume(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

        this.state = 'running';

        return Promise.resolve();
    }

    public suspend(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

        this.state = 'suspended';

        return Promise.resolve();
    }
}

export function read_loud(way: readonly FakeNode[], time: number): number {
    assert(way.length > 0, 'the list of nodes is empty');
    assert(time >= 0, 'the time is negative');

    const loud = way.reduce((level, { gain }) => level * gain.read_at(time), 1);
    assert(loud >= 0, 'the gain is negative');

    return loud;
}

function settle(value: number, goal: number, elapsed: number, slow: number): number {
    assert(Number.isFinite(value), 'the value is not finite');
    assert(Number.isFinite(goal), 'the target value is not finite');
    assert(elapsed >= 0, 'the elapsed time is negative');
    assert(slow >= 0, 'the time constant is negative');

    if (slow === 0) return value;

    const settled = goal + (value - goal) * Math.exp(-elapsed / slow);
    assert(Math.abs(settled - goal) <= Math.abs(value - goal) + 1e-9, 'the difference increases');

    return settled;
}
