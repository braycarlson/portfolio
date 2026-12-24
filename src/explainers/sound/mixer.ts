import { clamp } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { describe_sound, type SoundId, type SoundName } from './catalog';
import type { Library } from './library';

const CLIP_FROM = 0.7;
const CLIP_POINTS = 4097;
const CLIP_SPAN = 4;
const CUT_SECONDS = 0.045;
const FADE_PARTS = 4;
const LEVEL_FULL = 0.62;
const PAN_MOST = 0.8;
const ROOM_PARTS = 4;
const VOICES_MAX = 60;

export interface Voice extends SoundId {
    readonly gain: number;
    readonly out?: GainNode;
    readonly pan: number;
    readonly rate: number;
}

interface Playing {
    readonly gain: AudioParam;
    readonly name: SoundName;
    readonly source: AudioBufferSourceNode;
    readonly until: number;
}

function create_clip(): Float32Array<ArrayBuffer> {
    const curve = new Float32Array(CLIP_POINTS);
    const room = 1 - CLIP_FROM;

    for (let index = 0; index < CLIP_POINTS; index += 1) {
        const height = CLIP_SPAN * (2 * index / (CLIP_POINTS - 1) - 1);
        const past = Math.max(0, Math.abs(height) - CLIP_FROM);
        const kept = Math.min(Math.abs(height), CLIP_FROM) + room * Math.tanh(past / room);
        curve[index] = Math.sign(height) * kept;
    }

    assert(curve.every((height) => Math.abs(height) <= 1), 'nothing is louder than full');

    return curve;
}

export class Mixer {
    private readonly echo: GainNode;
    private readonly master: GainNode;
    private playing: readonly Playing[] = [];
    private rooms = 0;

    public readonly bed: GainNode;
    public readonly context: BaseAudioContext;
    public readonly library: Library;
    public readonly scene: GainNode;
    public readonly touch: GainNode;

    constructor(context: BaseAudioContext, library: Library) {
        assert(context.state !== 'closed', 'nothing can be heard any more');
        assert(library.complete, 'a sound is missing');

        this.context = context;
        this.library = library;
        this.bed = context.createGain();
        this.echo = context.createGain();
        this.master = context.createGain();
        this.scene = context.createGain();
        this.touch = context.createGain();

        const clip = context.createWaveShaper();
        const span = context.createGain();
        clip.curve = create_clip();
        span.gain.value = 1 / CLIP_SPAN;
        this.master.gain.value = 0;
        this.touch.gain.value = LEVEL_FULL;

        this.bed.connect(this.master);
        this.scene.connect(this.master);
        this.master.connect(span);
        this.touch.connect(span);
        span.connect(clip).connect(context.destination);
    }

    public cut(time: number): void {
        assert(time >= 0, 'time starts at zero');

        for (const { gain, source } of this.playing) {
            gain.cancelScheduledValues(time);
            gain.setTargetAtTime(0, time, CUT_SECONDS);
            source.stop(time + 2 * FADE_PARTS * CUT_SECONDS);
        }

        this.playing = [];
    }

    public fade(level: number, time: number, seconds: number): void {
        assert(level >= 0, 'nothing is quieter than silence');
        assert(time >= 0, 'time starts at zero');
        assert(seconds > 0, 'a fade takes time');

        this.master.gain.cancelScheduledValues(time);
        this.master.gain.setTargetAtTime(LEVEL_FULL * level, time, seconds / FADE_PARTS);
    }

    public furnish(): boolean {
        assert(this.rooms <= ROOM_PARTS, 'the room has fewer parts');

        if (this.rooms === ROOM_PARTS) return true;

        const { context, library } = this;
        const whole = library.find({ index: 0, name: 'room' });
        const size = Math.ceil(whole.length / ROOM_PARTS);
        const first = size * this.rooms;
        const length = Math.min(size, whole.length - first);
        const part = context.createBuffer(whole.numberOfChannels, length, whole.sampleRate);

        for (let side = 0; side < whole.numberOfChannels; side += 1) {
            part.copyToChannel(whole.getChannelData(side).subarray(first, first + size), side);
        }

        const convolver = context.createConvolver();
        const delay = context.createDelay(whole.duration);
        convolver.normalize = false;
        convolver.buffer = part;
        delay.delayTime.value = first / whole.sampleRate;
        this.echo.connect(delay).connect(convolver).connect(this.master);
        this.rooms += 1;

        return this.rooms === ROOM_PARTS;
    }

    public hush(level: number, time: number, seconds: number): void {
        assert(level >= 0, 'nothing is quieter than silence');
        assert(time >= 0, 'time starts at zero');
        assert(seconds > 0, 'a fade takes time');

        for (const { gain } of [this.echo, this.scene]) {
            gain.cancelScheduledValues(time);
            gain.setTargetAtTime(level, time, seconds / FADE_PARTS);
        }
    }

    public play({ gain, index, name, out = this.scene, pan, rate }: Voice, time: number): void {
        assert(gain >= 0, 'nothing is quieter than silence');
        assert(index < describe_sound(name).total, 'there are fewer of these');
        assert(out.context === this.context, 'both belong to the same picture');
        assert(Math.abs(pan) <= 1, 'a sound comes from the left, the right, or between');
        assert(rate > 0, 'nothing sounds backwards');
        assert(time >= 0, 'time starts at zero');

        this.playing = this.playing.filter(({ until }) => until > time);
        const { most, room } = describe_sound(name);
        const same = this.playing.filter((playing) => playing.name === name);

        if (same.length >= most) return;
        if (this.playing.length >= VOICES_MAX) return;

        const { context } = this;
        const buffer = this.library.find({ index, name });
        const level = context.createGain();
        const panner = context.createStereoPanner();
        const send = context.createGain();
        const source = context.createBufferSource();
        level.gain.value = gain;
        panner.pan.value = clamp(pan, -PAN_MOST, PAN_MOST);
        send.gain.value = room;
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(level).connect(panner).connect(out);
        panner.connect(send).connect(this.echo);
        source.start(time);

        const until = time + buffer.duration / rate;
        this.playing = [...this.playing, { gain: level.gain, name, source, until }];
    }
}
