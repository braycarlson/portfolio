import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Mixer } from './mixer';
import type { SoundName } from './catalog';

const BEND_SECONDS = 0.05;
const CHANGE_MIN = 0.01;
const RATE_MIN = 0.01;
const SIDES = Object.freeze([
    Object.freeze({ from: 0.13, pan: -0.65, rate: 0.98 }),
    Object.freeze({ from: 0.61, pan: 0.65, rate: 1.03 }),
]);

export class Layer {
    private readonly gain: GainNode;
    private level = 0;
    private rate = 1;
    private readonly sources: readonly AudioBufferSourceNode[];

    constructor(mixer: Mixer, name: SoundName, out: AudioNode, time: number) {
        assert(name.length > 0, 'the sound name is empty');
        assert(out.context === mixer.context, 'the output belongs to a different context');
        assert(time >= 0, 'the time is negative');

        const { context } = mixer;
        const buffer = mixer.library.find({ index: 0, name });
        this.gain = context.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(out);

        this.sources = SIDES.map(({ from, pan, rate }) => {
            const panner = context.createStereoPanner();
            const source = context.createBufferSource();
            panner.pan.value = pan;
            source.buffer = buffer;
            source.loop = true;
            source.playbackRate.value = rate;
            source.connect(panner).connect(this.gain);
            source.start(time, from * buffer.duration);

            return source;
        });
    }

    public bend(rate: number, time: number): void {
        assert(rate > 0, 'the playback rate is not positive');
        assert(time >= 0, 'the time is negative');

        if (Math.abs(rate - this.rate) < RATE_MIN) return;

        this.rate = rate;

        for (const [index, source] of this.sources.entries()) {
            source.playbackRate.setTargetAtTime(rate * at(SIDES, index).rate, time, BEND_SECONDS);
        }
    }

    public set(level: number, time: number, seconds: number): void {
        assert(level >= 0, 'the level is negative');
        assert(time >= 0, 'the time is negative');
        assert(seconds > 0, 'the fade time is not positive');

        const least = level > 0 ? CHANGE_MIN : Number.MIN_VALUE;

        if (Math.abs(level - this.level) < least) return;

        this.level = level;
        this.gain.gain.setTargetAtTime(level, time, seconds);
    }
}
