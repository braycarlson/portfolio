import { assert } from '@/assert';
import { project } from '@/philosophy/engine/camera';
import { clamp } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { describe_sound, type SoundName } from './catalog';
import { Layer } from './layer';
import { Mixer } from './mixer';
import { Pad } from './pad';
import { arrange, type Part } from './score';
import type { Cue, Flows } from '@/philosophy/engine/cues';
import type { Heard } from '@/philosophy/engine/stage';
import type { Library } from './library';
import type { ChordName } from './tuning';

const BACK_SECONDS = 0.1;
const FLOW_SECONDS = 0.07;
const GAIN_LOOSE = 0.12;
const LATE_SECONDS = 0.02;
const PAN_SHARE = 0.65;
const REST_LEAST = 0.3;
const REST_SECONDS = 14;
const REST_WAIT_SECONDS = 10;
const SEED = 77;
const SLOW_LEAST = 0.45;
const SLOW_SHARE = 0.35;
const SOFT_LEAST = 0.4;
const SOFT_SECONDS = 25;
const SOFTER = 0.8;
const STILL_LEVEL = 1.6;

export interface Music {
    readonly chord: ChordName;
    readonly tune: number;
}

interface Landed {
    readonly count: number;
    readonly time: number;
}

function slow_down(pace: number): number {
    assert(pace > 0, 'the pace is not positive');

    const rate = clamp(pace ** SLOW_SHARE, SLOW_LEAST, 1);
    assert(rate > 0, 'the playback rate is not positive');

    return rate;
}

export class Soundtrack {
    private heard_last = 0;
    private readonly landed = new Map<number, Landed>();
    private readonly last = new Map<SoundName, number>();
    private readonly layers: ReadonlyMap<keyof Flows, Layer>;
    private readonly pad: Pad;
    private readonly random = create_random(SEED);
    private tune = 0;

    public readonly mixer: Mixer;

    constructor(context: BaseAudioContext, library: Library, time: number) {
        assert(context.state !== 'closed', 'the audio context is closed');
        assert(library.complete, 'the library is not complete');
        assert(time >= 0, 'the time is negative');

        this.heard_last = time;
        this.mixer = new Mixer(context, library);
        const { bed, scene } = this.mixer;
        this.pad = new Pad(this.mixer, bed, time);
        new Layer(this.mixer, 'still', bed, time).set(STILL_LEVEL, time, 1);

        this.layers = new Map((['air', 'grind', 'stream'] as const).map((name) => {
            return [name, new Layer(this.mixer, name, scene, time)];
        }));
    }

    private find_rest(time: number): number {
        assert(time >= 0, 'the time is negative');

        const idle = Math.max(0, time - this.heard_last - REST_WAIT_SECONDS);
        const rest = REST_LEAST + (1 - REST_LEAST) * Math.exp(-idle / REST_SECONDS);
        assert(rest <= 1, 'the rest level is greater than 1');

        return rest;
    }

    private follow(flows: Flows, pace: number, time: number): void {
        assert(Math.min(...Object.values(flows)) >= 0, 'a flow is negative');
        assert(pace > 0, 'the pace is not positive');
        assert(time >= 0, 'the time is negative');

        for (const [name, layer] of this.layers) {
            layer.set(1 - Math.exp(-flows[name] * pace), time, FLOW_SECONDS);
            layer.bend(slow_down(pace), time);
        }
    }

    private pick_index({ index, name }: Part): number {
        assert(name.length > 0, 'the sound name is empty');
        assert(index === undefined || index >= 0, 'the sound index is negative');

        if (index !== undefined) return index;

        const { total } = describe_sound(name);
        const last = this.last.get(name) ?? total - 1;
        const step = total > 1 ? 1 + Math.floor((total - 1) * this.random()) : 0;
        const next = (last + step) % total;
        assert(next < total, 'the sound index is out of range');
        this.last.set(name, next);

        return next;
    }

    private play_cue(cue: Cue, { look, pace, total }: Heard, time: number): void {
        assert(cue.force >= 0, 'the force is negative');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');
        assert(pace > 0, 'the pace is not positive');
        assert(time >= 0, 'the time is negative');
        assert(total > 0, 'the number of stones is not positive');

        const pan = clamp(PAN_SHARE * project(look, cue.spot)[0], -1, 1);
        const soft = this.soften(cue, time);

        for (const part of arrange(cue, { total, tune: this.tune })) {
            const { loose, slows } = describe_sound(part.name);
            const { gain, name, rate = 1 } = part;
            const slowed = slows ? slow_down(pace) : 1;

            this.mixer.play({
                gain: soft * gain * this.vary(GAIN_LOOSE),
                index: this.pick_index(part),
                name,
                pan,
                rate: rate * slowed * this.vary(loose),
            }, time);
        }
    }

    private soften({ force, stone }: Cue, time: number): number {
        assert(force >= 0, 'the force is negative');
        assert(stone === null || stone >= 0, 'the stone index is negative');
        assert(time >= 0, 'the time is negative');

        if (stone === null) return 1;

        const before = this.landed.get(stone) ?? { count: 0, time };
        const count = before.count * Math.exp((before.time - time) / SOFT_SECONDS);
        const soft = Math.max(SOFT_LEAST, SOFTER ** count);
        assert(soft <= 1, 'the softening factor is greater than 1');
        this.landed.set(stone, { count: count + Math.min(1, force), time });

        return soft;
    }

    private vary(share: number): number {
        assert(share >= 0, 'the share is negative');
        assert(share < 1, 'the share is not less than 1');

        return 1 + share * (2 * this.random() - 1);
    }

    public hear(heard: Heard, now: number): void {
        assert(heard.pace > 0, 'the pace is not positive');
        assert(now >= 0, 'the audio time is negative');

        const { cues, cuts, flows, lamp, pace } = heard;
        const news = cuts || cues.length > 0;

        if (cuts) this.mixer.cut(now);
        if (news) this.heard_last = now;

        this.mixer.furnish();
        this.follow(flows, pace, now);
        this.pad.glow(lamp, this.find_rest(now), now);

        for (const cue of cues) {
            this.play_cue(cue, heard, now + Math.max(0, LATE_SECONDS - cue.late / pace));
        }
    }

    public hush(quiet: boolean, time: number, seconds: number): void {
        assert(typeof quiet === 'boolean', 'the quiet flag is not a boolean');
        assert(seconds > 0, 'the fade time is not positive');
        assert(time >= 0, 'the time is negative');

        this.mixer.hush(quiet ? 0 : 1, time, quiet ? seconds : BACK_SECONDS);
    }

    public tap(time: number): void {
        assert(time >= 0, 'the time is negative');

        this.mixer.furnish();

        this.mixer.play({
            gain: 1,
            index: this.pick_index({ gain: 1, name: 'tap' }),
            name: 'tap',
            out: this.mixer.touch,
            pan: 0,
            rate: this.vary(describe_sound('tap').loose),
        }, time);
    }

    public turn({ chord, tune }: Music, time: number): void {
        assert(chord.length > 0, 'the chord name is empty');
        assert(tune >= 0, 'the tune index is negative');
        assert(time >= 0, 'the time is negative');

        if (tune !== this.tune) this.landed.clear();

        this.heard_last = time;
        this.tune = tune;
        this.pad.play(chord, time);
    }
}
