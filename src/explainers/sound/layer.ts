import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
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
        assert(name.length > 0, 'a sound has a name');
        assert(out.context === mixer.context, 'both belong to the same picture');
        assert(time >= 0, 'time starts at zero');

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
        assert(rate > 0, 'nothing sounds backwards');
        assert(time >= 0, 'time starts at zero');

        if (Math.abs(rate - this.rate) < RATE_MIN) return;

        this.rate = rate;

        for (const [index, source] of this.sources.entries()) {
            source.playbackRate.setTargetAtTime(rate * at(SIDES, index).rate, time, BEND_SECONDS);
        }
    }

    public set(level: number, time: number, seconds: number): void {
        assert(level >= 0, 'nothing is quieter than silence');
        assert(time >= 0, 'time starts at zero');
        assert(seconds > 0, 'a fade takes time');

        const least = level > 0 ? CHANGE_MIN : Number.MIN_VALUE;

        if (Math.abs(level - this.level) < least) return;

        this.level = level;
        this.gain.gain.setTargetAtTime(level, time, seconds);
    }
}
