import { assert } from '@/assert';
import type { Clip } from './clips';

const HAND_LATER = 0.6;
const OPEN = 2.2;
const SETTLES = 4;

export class Desk {
    public readonly context: BaseAudioContext;
    public readonly floor: GainNode;
    public readonly hand: GainNode;

    constructor(context: BaseAudioContext) {
        assert(context.sampleRate > 0, 'the sample rate is not positive');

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
        this.floor.connect(guard);
        this.hand.connect(guard);
        guard.connect(context.destination);
    }

    public open_hall(walls: AudioBuffer, level: number): GainNode {
        assert(walls.duration > 0, 'the duration of the impulse response is not positive');
        assert(level > 0, 'the reverb level is not positive');

        const echo = this.context.createConvolver();
        const entrance = this.context.createGain();
        echo.normalize = false;
        echo.buffer = walls;
        entrance.gain.value = level;
        entrance.connect(echo).connect(this.floor);

        return entrance;
    }

    public rest(seconds: number): void {
        assert(seconds > 0, 'the fade time is not positive');
        assert(HAND_LATER > 0, 'the fade delay of the hand bus is not positive');

        const now = this.context.currentTime;
        this.floor.gain.cancelScheduledValues(now);
        this.floor.gain.setTargetAtTime(0, now, seconds / SETTLES);
        this.hand.gain.setTargetAtTime(0, now + HAND_LATER, seconds / SETTLES);
    }

    public wake(seconds: number): void {
        assert(seconds > 0, 'the fade time is not positive');

        const now = this.context.currentTime;
        this.floor.gain.cancelScheduledValues(now);
        this.floor.gain.setTargetAtTime(OPEN, now, seconds / SETTLES);
        this.hand.gain.cancelScheduledValues(now);
        this.hand.gain.setValueAtTime(OPEN, now);
        assert(this.floor !== this.hand, 'the floor and the hand are the same node');
    }
}

export function cut_walls(context: BaseAudioContext, { buffer, from, long }: Clip): AudioBuffer {
    assert(context.sampleRate > 0, 'the sample rate is not positive');
    assert(buffer.duration >= from + long, 'the clip ends after the end of its buffer');
    assert(from >= 0, 'the start time of the clip is negative');
    assert(long > 0, 'the duration of the clip is not positive');

    const { numberOfChannels: sides, sampleRate: rate } = buffer;
    const count = Math.floor(long * rate);
    const first = Math.floor(from * rate);
    const samples = Array.from({ length: sides }, () => new Float32Array(count));

    for (const [side, wall] of samples.entries()) buffer.copyFromChannel(wall, side, first);

    const power = samples.reduce((sum, wall) => sum + find_power(wall), 0) / sides;
    assert(power > 0, 'the power of the impulse response is not positive');

    const loud = Math.sqrt(power);
    const walls = context.createBuffer(sides, count, rate);

    for (const [side, wall] of samples.entries()) {
        soften(wall, loud);
        walls.copyToChannel(wall, side);
    }

    return walls;
}

function find_power(samples: Float32Array): number {
    assert(samples.length > 0, 'the list of samples is empty');

    let power = 0;

    for (let index = 0; index < samples.length; index += 1) power += (samples[index] ?? 0) ** 2;

    assert(Number.isFinite(power), 'the power of the samples is not finite');

    return power;
}

function soften(samples: Float32Array, loud: number): void {
    assert(samples.length > 0, 'the list of samples is empty');
    assert(loud > 0, 'the loudness of the impulse response is not positive');

    for (let index = 0; index < samples.length; index += 1) {
        samples[index] = (samples[index] ?? 0) / loud;
    }
}
