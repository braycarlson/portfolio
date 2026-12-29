import { assert } from '@/assert';
import type { Clip } from './clips';

const LEVEL_STEP = 0.01;
const PAN_STEP = 0.01;
const SETTLES = 4;

export interface Entry {
    readonly clip: Clip;
    readonly fade: number;
    readonly level: number;
    readonly loops: boolean;
    readonly pan: number;
    readonly rate: number;
    readonly room: number;
    readonly share: number;
}

export interface Goal {
    readonly floor: AudioNode;
    readonly hall: AudioNode | null;
}

export class Voice {
    public ended = false;
    private readonly context: BaseAudioContext;
    private readonly gain: GainNode;
    private level: number;
    private readonly nodes: readonly AudioNode[];
    private readonly pan: StereoPannerNode;
    private side: number;
    private readonly source: AudioBufferSourceNode;

    constructor(context: BaseAudioContext, entry: Entry, { floor, hall }: Goal) {
        assert(context.sampleRate > 0, 'the sample rate is not positive');
        assert(entry.clip.long > 0, 'the duration of the clip is not positive');
        assert(entry.rate > 0, 'the playback rate is not positive');
        assert(entry.share >= 0, 'the start position in the loop is negative');
        assert(entry.share < 1, 'the start position in the loop is not less than 1');
        assert(floor !== hall, 'the floor and the hall are the same node');

        const { clip: { buffer, from, long }, level, loops, pan, rate, share } = entry;
        this.context = context;
        this.gain = context.createGain();
        this.level = level;
        this.pan = context.createStereoPanner();
        this.pan.pan.value = pan;
        this.side = pan;
        this.source = context.createBufferSource();
        this.source.buffer = buffer;
        this.source.onended = this.finish.bind(this);
        this.source.playbackRate.value = rate;
        this.source.connect(this.gain).connect(this.pan).connect(floor);
        this.nodes = [this.source, this.gain, this.pan, ...this.send(entry.room, hall)];
        this.enter(level, entry.fade);

        if (loops) {
            this.source.loop = true;
            this.source.loopStart = from;
            this.source.loopEnd = from + long;
            this.source.start(0, from + long * share);
        } else {
            this.source.start(0, from, long);
        }
    }

    public cut(): void {
        if (this.ended) return;

        this.source.onended = null;
        this.source.stop();
        this.finish();
        assert(this.ended, 'the voice has not ended');
    }

    public move(level: number, pan: number, seconds: number): void {
        assert(level >= 0, 'the level is negative');
        assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
        assert(seconds > 0, 'the fade time is not positive');

        if (this.ended) return;

        const now = this.context.currentTime;

        if (Math.abs(level - this.level) > LEVEL_STEP) {
            this.gain.gain.setTargetAtTime(level, now, seconds / SETTLES);
            this.level = level;
        }

        if (Math.abs(pan - this.side) > PAN_STEP) {
            this.pan.pan.setTargetAtTime(pan, now, seconds / SETTLES);
            this.side = pan;
        }
    }

    public stop(seconds: number): void {
        assert(seconds > 0, 'the fade time is not positive');

        if (this.ended) return;

        const now = this.context.currentTime;
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setTargetAtTime(0, now, seconds / SETTLES);
        this.source.stop(now + seconds * 1.5);
        assert(!this.ended, 'the voice has already ended');
    }

    private enter(level: number, fade: number): void {
        assert(fade >= 0, 'the fade time is negative');
        assert(level >= 0, 'the level is negative');

        const { gain } = this.gain;

        if (fade === 0) {
            gain.value = level;

            return;
        }

        gain.value = 0;
        gain.setTargetAtTime(level, this.context.currentTime, fade / SETTLES);
    }

    private finish(): void {
        this.ended = true;

        for (const node of this.nodes) node.disconnect();
    }

    private send(level: number, hall: AudioNode | null): AudioNode[] {
        assert(hall !== this.pan, 'the hall and the panner are the same node');
        assert(level >= 0, 'the reverb level is negative');
        assert(level <= 1, 'the reverb level is greater than 1');

        if (hall === null) return [];
        if (level === 0) return [];

        const door = this.context.createGain();
        door.gain.value = level;
        this.pan.connect(door).connect(hall);

        return [door];
    }
}
