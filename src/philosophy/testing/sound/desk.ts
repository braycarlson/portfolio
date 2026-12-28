import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import type { Clip } from './clips';

const GLOW_FULL = 0.12;
const HAND_LATER = 0.6;
const LISTEN = 1024;
const OPEN = 2.2;
const SETTLES = 4;

export class Desk {
    public readonly context: BaseAudioContext;
    public readonly floor: GainNode;
    public readonly hand: GainNode;
    private readonly heard = new Float32Array(LISTEN);
    private readonly listener: AnalyserNode;

    constructor(context: BaseAudioContext) {
        assert(context.sampleRate > 0, 'the sound has no speed');

        const guard = context.createDynamicsCompressor();
        guard.attack.value = 0.003;
        guard.knee.value = 4;
        guard.ratio.value = 20;
        guard.release.value = 0.18;
        guard.threshold.value = -3;

        this.context = context;
        this.floor = context.createGain();
        this.floor.gain.value = 0;
        this.hand = context.createGain();
        this.listener = context.createAnalyser();
        this.listener.fftSize = LISTEN;
        this.floor.connect(guard);
        this.hand.connect(guard);
        guard.connect(context.destination);
        guard.connect(this.listener);
        assert(this.heard.length === LISTEN, 'nobody listens');
    }

    public open_hall(walls: AudioBuffer, level: number): GainNode {
        assert(walls.duration > 0, 'the place has no walls');
        assert(level > 0, 'the walls are silent');

        const echo = this.context.createConvolver();
        const entrance = this.context.createGain();
        echo.normalize = false;
        echo.buffer = walls;
        entrance.gain.value = level;
        entrance.connect(echo).connect(this.floor);

        return entrance;
    }

    public read_glow(): number {
        this.listener.getFloatTimeDomainData(this.heard);

        const power = this.heard.reduce((sum, value) => sum + value ** 2, 0) / LISTEN;
        const glow = clamp(Math.sqrt(power) / GLOW_FULL, 0, 1);
        assert(power >= 0, 'the sound has no power');
        assert(glow <= 1, 'the lantern glows no brighter than bright');

        return glow;
    }

    public rest(seconds: number): void {
        assert(seconds > 0, 'the world is not cut, it is faded');
        assert(HAND_LATER > 0, 'nobody hears the flame go out');

        const now = this.context.currentTime;
        this.floor.gain.cancelScheduledValues(now);
        this.floor.gain.setTargetAtTime(0, now, seconds / SETTLES);
        this.hand.gain.setTargetAtTime(0, now + HAND_LATER, seconds / SETTLES);
    }

    public wake(seconds: number): void {
        assert(seconds > 0, 'the world is not switched, it is faded');

        const now = this.context.currentTime;
        this.floor.gain.cancelScheduledValues(now);
        this.floor.gain.setTargetAtTime(OPEN, now, seconds / SETTLES);
        this.hand.gain.cancelScheduledValues(now);
        this.hand.gain.setValueAtTime(OPEN, now);
        assert(this.floor !== this.hand, 'the hand is part of the world');
    }
}

export function cut_walls(context: BaseAudioContext, { buffer, from, long }: Clip): AudioBuffer {
    assert(context.sampleRate > 0, 'the sound has no speed');
    assert(buffer.duration >= from + long, 'a clip ends inside its recording');
    assert(from >= 0, 'a clip begins inside its recording');
    assert(long > 0, 'the place has no walls');

    const { numberOfChannels: sides, sampleRate: rate } = buffer;
    const count = Math.floor(long * rate);
    const first = Math.floor(from * rate);
    const samples = Array.from({ length: sides }, () => new Float32Array(count));

    for (const [side, wall] of samples.entries()) buffer.copyFromChannel(wall, side, first);

    const power = samples.reduce((sum, wall) => sum + find_power(wall), 0) / sides;
    assert(power > 0, 'the walls give nothing back');

    const loud = Math.sqrt(power);
    const walls = context.createBuffer(sides, count, rate);

    for (const [side, wall] of samples.entries()) {
        soften(wall, loud);
        walls.copyToChannel(wall, side);
    }

    return walls;
}

function find_power(samples: Float32Array): number {
    assert(samples.length > 0, 'there is nothing to hear');

    let power = 0;

    for (let index = 0; index < samples.length; index += 1) power += (samples[index] ?? 0) ** 2;

    assert(Number.isFinite(power), 'a sample is not a number');

    return power;
}

function soften(samples: Float32Array, loud: number): void {
    assert(samples.length > 0, 'there is nothing to hear');
    assert(loud > 0, 'the walls give nothing back');

    for (let index = 0; index < samples.length; index += 1) {
        samples[index] = (samples[index] ?? 0) / loud;
    }
}
