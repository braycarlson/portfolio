import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { TONE_HERTZ } from './layers';
import { CHORDS, TONIC_HERTZ, type ChordName } from './tuning';
import type { Mixer } from './mixer';

const BREATH_DEPTH = 130;
const BREATH_HERTZ = 0.06;
const FADE_SECONDS = 1;
const GLOW_SECONDS = 0.3;
const GONE_PARTS = 6;
const LEVEL_CHANGE = 0.01;
const LEVEL_FULL = 1.8;
const LEVELS = Object.freeze([0.4, 0.75, 0.85, 0.7, 0.55]);
const PANS = Object.freeze([0.12, 0.45, 0.7, 0.85, 0.6]);
const SHARP_DARK = 380;
const SHARP_LIT = 620;

interface Sounding {
    readonly gain: GainNode;
    readonly sources: readonly AudioBufferSourceNode[];
}

export class Pad {
    private chord: ChordName | null = null;
    private readonly filter: BiquadFilterNode;
    private readonly gain: GainNode;
    private level = 0;
    private readonly mixer: Mixer;
    private sounding: Sounding | null = null;

    constructor(mixer: Mixer, out: AudioNode, time: number) {
        assert(out.context === mixer.context, 'the output belongs to a different context');
        assert(time >= 0, 'the time is negative');

        const { context } = mixer;
        const breath = context.createOscillator();
        const depth = context.createGain();
        this.filter = context.createBiquadFilter();
        this.gain = context.createGain();
        this.mixer = mixer;
        breath.frequency.value = BREATH_HERTZ;
        depth.gain.value = BREATH_DEPTH;
        this.filter.type = 'lowpass';
        this.filter.Q.value = -3;
        this.gain.gain.value = 0;
        breath.connect(depth).connect(this.filter.frequency);
        breath.start(time);
        this.filter.connect(this.gain).connect(out);
        this.glow(1, 1, time);
    }

    private create_note(pitch: number, index: number, out: AudioNode, time: number) {
        assert(pitch > 0, 'the pitch is not positive');
        assert(index >= 0, 'the note index is negative');
        assert(out.context === this.mixer.context, 'the output belongs to a different context');
        assert(time >= 0, 'the time is negative');

        const { mixer } = this;
        const { context } = mixer;
        const buffer = mixer.library.find({ index: 0, name: 'tone' });
        const wide = PANS[index] ?? 0;

        return [-1, 1].map((side) => {
            const level = context.createGain();
            const panner = context.createStereoPanner();
            const source = context.createBufferSource();
            level.gain.value = LEVELS[index] ?? 0;
            panner.pan.value = side * wide;
            source.buffer = buffer;
            source.loop = true;
            source.playbackRate.value = pitch * TONIC_HERTZ / TONE_HERTZ;
            source.connect(level).connect(panner).connect(out);
            const from = (0.37 * index + (side > 0 ? 0.5 : 0)) % 1;
            source.start(time, from * buffer.duration);

            return source;
        });
    }

    public glow(lamp: number, rest: number, time: number): void {
        assert(lamp >= 0, 'the lamp level is negative');
        assert(rest >= 0, 'the rest level is negative');
        assert(time >= 0, 'the time is negative');

        const lit = clamp(lamp, 0, 1.4);
        const level = LEVEL_FULL * rest * lit ** 1.6;

        if (Math.abs(level - this.level) < LEVEL_CHANGE) return;

        this.level = level;
        const sharp = SHARP_DARK + SHARP_LIT * lit ** 2;
        this.filter.frequency.setTargetAtTime(sharp, time, GLOW_SECONDS);
        this.gain.gain.setTargetAtTime(level, time, GLOW_SECONDS);
    }

    public play(chord: ChordName, time: number): void {
        assert(chord in CHORDS, 'the chord does not exist');
        assert(time >= 0, 'the time is negative');

        if (chord === this.chord) return;

        if (this.sounding) {
            const { gain, sources } = this.sounding;
            gain.gain.cancelScheduledValues(time);
            gain.gain.setTargetAtTime(0, time, FADE_SECONDS);

            for (const source of sources) source.stop(time + GONE_PARTS * FADE_SECONDS);
        }

        const gain = this.mixer.context.createGain();
        gain.gain.setValueAtTime(0, time);
        gain.gain.setTargetAtTime(1, time, FADE_SECONDS);
        gain.connect(this.filter);

        const sources = CHORDS[chord].flatMap((pitch, index) => {
            return this.create_note(pitch, index, gain, time);
        });

        this.chord = chord;
        this.sounding = { gain, sources };
    }
}
