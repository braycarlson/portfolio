import { assert } from '@/assert';
import { look_through } from '@/philosophy/engine/camera';
import { describe_sound, SOUNDS } from '../catalog';
import { Library } from '../library';
import type { Heard } from '@/philosophy/engine/stage';

const PART_SAMPLES = 480;
const ROOM_SAMPLES = 4800;

const LENS = Object.freeze({
    distance: 20,
    fov: 36,
    pitch: 25,
    shift: [0, 0],
    target: [0, 0, 0],
    yaw: 0,
    zoom: 1,
} as const);

export const HEARD_NOTHING: Heard = Object.freeze({
    cues: [],
    cuts: false,
    flows: { air: 0, grind: 0, stream: 0 },
    lamp: 1,
    look: look_through(LENS, 16 / 9),
    pace: 1,
    total: 9,
});

export interface Goal {
    readonly time: number;
    readonly value: number;
}

type Out = FakeNode | FakeParam;

export class FakeBuffer {
    private readonly sides: readonly Float32Array[];

    public readonly duration: number;
    public readonly length: number;
    public readonly numberOfChannels: number;
    public readonly sampleRate: number;

    constructor(number_of_channels: number, length: number, sample_rate: number) {
        assert(length > 0, 'the buffer is empty');
        assert(number_of_channels > 0, 'the number of channels is not positive');
        assert(sample_rate > 0, 'the sample rate is not positive');

        this.duration = length / sample_rate;
        this.length = length;
        this.numberOfChannels = number_of_channels;
        this.sampleRate = sample_rate;
        this.sides = Array.from({ length: number_of_channels }, () => new Float32Array(length));
    }

    public copyToChannel(samples: Float32Array, side: number): void {
        assert(samples.length <= this.length, 'the number of samples exceeds the buffer length');
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        this.getChannelData(side).set(samples);
    }

    public getChannelData(side: number): Float32Array {
        assert(side < this.numberOfChannels, 'the channel index is out of range');

        const samples = this.sides[side];
        assert(samples !== undefined, 'the channel does not exist');

        return samples;
    }
}

export class FakeParam {
    public goals: readonly Goal[] = [];
    public value: number;

    constructor(value = 0) {
        assert(Number.isFinite(value), 'the level is not finite');

        this.value = value;
    }

    private keep(value: number, time: number): void {
        assert(Number.isFinite(value), 'the level is not finite');
        assert(time >= 0, 'the time is negative');

        this.goals = [...this.goals, { time, value }];
        this.value = value;
    }

    public cancelScheduledValues(time: number): void {
        assert(time >= 0, 'the time is negative');

        this.goals = this.goals.filter((goal) => goal.time < time);
    }

    public setTargetAtTime(value: number, time: number, seconds: number): void {
        assert(Number.isFinite(value), 'the level is not finite');
        assert(seconds > 0, 'the fade time is not positive');
        assert(time >= 0, 'the time is negative');

        this.keep(value, time);
    }

    public setValueAtTime(value: number, time: number): void {
        assert(Number.isFinite(value), 'the level is not finite');
        assert(time >= 0, 'the time is negative');

        this.keep(value, time);
    }
}

export class FakeNode {
    public readonly Q = new FakeParam();
    public buffer: FakeBuffer | null = null;
    public readonly context: FakeContext;
    public readonly delayTime = new FakeParam();
    public readonly frequency = new FakeParam();
    public readonly gain = new FakeParam(1);
    public readonly kind: string;
    public outs: readonly Out[] = [];
    public readonly pan = new FakeParam();
    public readonly playbackRate = new FakeParam(1);
    public started: number | null = null;
    public stopped: number | null = null;

    constructor(context: FakeContext, kind: string) {
        assert(Array.isArray(context.nodes), 'the context has no list of nodes');
        assert(kind.length > 0, 'the node kind is empty');

        this.context = context;
        this.kind = kind;
    }

    public connect<Next extends Out>(next: Next): Next {
        assert(!this.outs.includes(next), 'the output is already connected');

        this.outs = [...this.outs, next];

        return next;
    }

    public start(time: number): void {
        assert(time >= 0, 'the time is negative');
        assert(this.started === null, 'the node has already started');

        this.started = time;
    }

    public stop(time: number): void {
        assert(time >= 0, 'the time is negative');
        assert(this.started !== null, 'the node has not started');

        this.stopped = time;
    }
}

export class FakeContext {
    public readonly destination: FakeNode;
    public nodes: readonly FakeNode[] = [];
    public state: AudioContextState = 'running';

    constructor() {
        this.destination = this.create('destination');
        Object.defineProperty(this, 'currentTime', { value: 0 });
    }

    private create(kind: string): FakeNode {
        assert(kind.length > 0, 'the node kind is empty');

        const node = new FakeNode(this, kind);
        this.nodes = [...this.nodes, node];

        return node;
    }

    public createBiquadFilter(): FakeNode {
        return this.create('filter');
    }

    public createBuffer(sides: number, length: number, sample_rate: number): FakeBuffer {
        assert(length > 0, 'the buffer is empty');
        assert(sample_rate > 0, 'the sample rate is not positive');
        assert(sides > 0, 'the number of channels is not positive');

        return new FakeBuffer(sides, length, sample_rate);
    }

    public createBufferSource(): FakeNode {
        return this.create('source');
    }

    public createConvolver(): FakeNode {
        return this.create('convolver');
    }

    public createDelay(): FakeNode {
        return this.create('delay');
    }

    public createGain(): FakeNode {
        return this.create('gain');
    }

    public createOscillator(): FakeNode {
        return this.create('oscillator');
    }

    public createStereoPanner(): FakeNode {
        return this.create('panner');
    }

    public createWaveShaper(): FakeNode {
        return this.create('shaper');
    }

    public find(kind: string): readonly FakeNode[] {
        assert(kind.length > 0, 'the node kind is empty');

        return this.nodes.filter((node) => node.kind === kind);
    }
}

export function create_fake_buffer(options: AudioBufferOptions): AudioBuffer {
    assert(options.length > 0, 'the buffer is empty');

    const { length, numberOfChannels: sides = 1, sampleRate: rate } = options;

    return new FakeBuffer(sides, length, rate) as unknown as AudioBuffer;
}

export function fill_library(): Library {
    const library = new Library({ create_buffer: create_fake_buffer });

    for (const [place, { index, name }] of SOUNDS.entries()) {
        const length = describe_sound(name).loudness === null ? ROOM_SAMPLES : PART_SAMPLES + place;
        library.add({ index, name, samples: new Float32Array(length).fill(place + 1) });
    }

    assert(library.complete, 'the library is not complete');

    return library;
}

export function next_of(node: FakeNode): FakeNode {
    assert(node.outs.length === 1, 'the node does not have exactly 1 output');

    const [next] = node.outs;
    assert(next instanceof FakeNode, 'the output is not a node');

    return next;
}
