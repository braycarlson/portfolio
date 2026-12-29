import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { read_due, read_level, read_wear, type ClockName, type Cue, type Moment } from './cue';
import { Voice } from './voice';
import type { Clip, Clips } from './clips';
import type { Delay } from './delay';
import type { Desk } from './desk';
import type { Pulse } from './pulse';

const BACK = 0.05;
const DRIFT_LEAST = 0.012;
const DRIFT_MOST = 0.25;
const FADE_AGAIN = 0.03;
const FADE_BED = 1.6;
const FADE_FIRST = 0.5;
const FADE_HOLD = 0.06;
const FADE_NEAR = 0.01;
const FADE_REWIND = 0.4;
const GLIDE = 0.07;
const HOLD = 0.05;
const JOIN_LEAST = 1.5;
const LATE_MOST = 0.1;
const LOOKAHEAD = 0.12;
const NONE = -1e6;
const RESTARTS_MOST = 2;
const STEER = 0.08;
const STEER_MOST = 0.006;

interface Start {
    readonly round: number;
    readonly when: number;
}

export class Part {
    public readonly source: Clips;
    private count = 0;
    private cue: Cue;
    private readonly desk: Desk;
    private readonly dry: GainNode;
    private goal = -1;
    private last = NaN;
    private readonly level: GainNode;
    private moved = 0;
    private restarts = 0;
    private round = NONE;
    private tune: Voice | null = null;
    private voices: readonly Voice[] = [];
    private readonly wet: GainNode;

    constructor(cue: Cue, source: Clips, desk: Desk) {
        assert(source.find(at(cue.clips, 0)) !== null, `the recording has no clip for ${cue.name}`);
        assert(desk.context.sampleRate > 0, 'the sample rate is not positive');

        this.cue = cue;
        this.desk = desk;
        this.source = source;
        this.dry = desk.context.createGain();
        this.dry.gain.value = cue.dry;
        this.level = desk.context.createGain();
        this.wet = desk.context.createGain();
        this.wet.gain.value = cue.room;
        this.level.connect(this.dry).connect(desk.floor);
        this.level.connect(this.wet).connect(desk.room);
    }

    public get clock(): ClockName {
        return this.cue.clock;
    }

    public get quiet(): boolean {
        return this.voices.every(({ ended }) => ended);
    }

    public close(): void {
        assert(this.quiet, 'a voice of the part has not ended');

        this.level.disconnect();
        this.dry.disconnect();
        this.wet.disconnect();
    }

    public fits(other: Cue, source: Clips): boolean {
        assert(other.name.length > 0, 'the cue name is empty');
        assert(source !== null, 'the recording is null');

        const { cue } = this;

        return [
            source === this.source,
            other.name === cue.name,
            other.clock === cue.clock,
            other.every === cue.every,
            other.from === cue.from,
            other.clips.join() === cue.clips.join(),
        ].every(Boolean);
    }

    public follow(moment: Moment, pulse: Pulse, { late, pace }: Delay): void {
        assert(moment.since >= 0, 'the elapsed time is negative');
        assert(pulse.now >= pulse.heard, 'the current time is before the sound');
        assert(late >= 0, 'the delay is negative');
        assert(pace >= 0, 'the catch-up pace is negative');

        const time = moment[this.cue.clock];
        const moved = Number.isNaN(this.last) ? 0 : time - this.last;
        this.last = time;
        this.voices = this.voices.filter(({ ended }) => !ended);
        this.mix(moment, pulse.now);

        if (this.tune?.ended) this.tune = null;

        if (this.cue.kind === 'bed') {
            this.hum(pulse.now);
        } else if (moved > 0) {
            this.moved = pulse.now;
            this.play(time - late, pulse, 1 + pace);
        } else {
            this.pause(moved, pulse.now);
        }
    }

    public is_room_tone(house: Clips): boolean {
        assert(house !== null, 'the house recording is null');

        return this.source === house && this.cue.kind === 'bed';
    }

    public leave(now: number, fade: number): void {
        assert(now >= 0, 'the audio time is negative');
        assert(fade > 0, 'the fade time is not positive');

        for (const voice of this.voices) voice.stop(now, fade);
    }

    public renew(cue: Cue, now: number): void {
        assert(cue.name === this.cue.name, 'the names of the two cues differ');
        assert(now >= 0, 'the audio time is negative');

        this.cue = cue;
        this.restarts = 0;
        this.dry.gain.setTargetAtTime(cue.dry, now, GLIDE);
        this.wet.gain.setTargetAtTime(cue.room, now, GLIDE);
    }

    private drop(now: number, fade: number): void {
        assert(now >= 0, 'the audio time is negative');
        assert(fade > 0, 'the fade time is not positive');

        this.tune?.stop(now, fade);
        this.tune = null;
        this.round = NONE;
    }

    private find(round: number): Clip {
        assert(Number.isInteger(round), 'the round number is not an integer');

        const { clips } = this.cue;
        const name = at(clips, (round % clips.length + clips.length) % clips.length);
        const clip = this.source.find(name);
        assert(clip !== null, `the recording has no clip called ${name}`);

        return clip;
    }

    private find_start(time: number, { heard, now }: Pulse): Start | null {
        assert(Number.isFinite(time), 'the time is not finite');
        assert(now >= heard, 'the current time is before the sound');

        const { cue, round, tune } = this;

        if (tune) {
            if (cue.every === 0) return null;

            const left = tune.read_left(cue.every, now);

            return left < LOOKAHEAD ? { round: round + 1, when: now + left } : null;
        }

        const { lead } = this.find(0);
        const due = read_due(cue, time, LOOKAHEAD + now - heard + lead);

        if (due === null) return null;

        return due.round === round ? null : { round: due.round, when: heard - due.late };
    }

    private hum(now: number): void {
        assert(now >= 0, 'the audio time is negative');

        if (this.voices.length > 0) return;

        this.sing({ round: 0, when: now }, { heard: now, now });
    }

    private is_joined(round: number, late: number, long: number): boolean {
        assert(Number.isInteger(round), 'the round number is not an integer');
        assert(Number.isFinite(late), 'the delay is not finite');
        assert(long > 0, 'the duration of the clip is not positive');

        if (late <= 0) return false;

        if (this.cue.kind !== 'music') {
            if (long < JOIN_LEAST) return false;
        }

        return round > 0 || late > LATE_MOST;
    }

    private mix(moment: Moment, now: number): void {
        assert(moment.since >= 0, 'the elapsed time is negative');
        assert(now >= 0, 'the audio time is negative');

        const { gain } = this.level;
        const goal = read_level(this.cue, moment);
        const first = this.goal < 0;

        if (Math.abs(goal - this.goal) < 0.005) return;

        this.goal = goal;

        if (first) gain.value = goal;
        else gain.setTargetAtTime(goal, now, GLIDE);
    }

    private pause(moved: number, now: number): void {
        assert(moved <= 0, 'the clock change is greater than 0');
        assert(now >= 0, 'the audio time is negative');

        if (moved < -BACK) {
            this.drop(now, FADE_REWIND);

            return;
        }

        if (this.tune === null) return;
        if (now - this.moved > HOLD) this.drop(now, FADE_HOLD);
    }

    private play(time: number, pulse: Pulse, pace: number): void {
        assert(Number.isFinite(time), 'the time is not finite');
        assert(pulse.now >= pulse.heard, 'the current time is before the sound');
        assert(pace >= 1, 'the playback rate is less than 1');

        if (this.tune) this.steer(this.tune, time, pulse, pace);

        const start = this.find_start(time, pulse);

        if (start) this.sing(start, pulse);
    }

    private read_entry(round: number, late: number, { lead, long }: Clip): number {
        assert(Number.isInteger(round), 'the round number is not an integer');
        assert(Number.isFinite(late), 'the delay is not finite');
        assert(long > lead, 'the clip is not longer than its lead');

        const whole = Math.max(-lead, late > 0 ? -FADE_NEAR : late);
        const entry = this.is_joined(round, late, long) ? late : whole;
        assert(entry >= -lead, 'the start position is before the clip begins');

        return entry;
    }

    private read_fade(from: number, { lead }: Clip): number {
        assert(Number.isFinite(from), 'the start position is not finite');
        assert(lead >= 0, 'the lead time of the clip is negative');

        const { count, cue } = this;

        if (cue.kind === 'bed') return FADE_BED;
        if (from + lead <= 0) return 0;
        if (from + lead <= LATE_MOST) return FADE_NEAR;
        if (cue.kind === 'music') return count === 0 ? FADE_FIRST : FADE_AGAIN;

        return clamp(-from / 2, FADE_AGAIN, FADE_FIRST);
    }

    private sing({ round, when }: Start, { heard, now }: Pulse): void {
        assert(Number.isInteger(round), 'the round number is not an integer');
        assert(Number.isFinite(when), 'the start time of the voice is not finite');
        assert(now >= heard, 'the current time is before the sound');

        const { count, cue, desk } = this;
        const clip = this.find(cue.every > 0 ? round : count);
        const late = now - when;
        const tunes = cue.kind === 'music';
        this.round = round;

        if (round >= cue.rounds) return;
        if (late + FADE_HOLD > Math.min(cue.long, clip.long - clip.lead)) return;

        if (!tunes) {
            if (heard - when > LATE_MOST) return;
        }

        const from = this.read_entry(round, late, clip);
        const voice = new Voice(desk.context, clip, {
            fade: this.read_fade(from, clip),
            from,
            level: cue.kind === 'effect' ? read_wear(count) : 1,
            loops: cue.kind === 'bed',
            until: cue.long,
            when: Math.max(now, when - clip.lead),
        }, this.level);

        this.count += 1;
        this.tune = tunes ? voice : null;
        this.voices = [...this.voices, voice];
    }

    private steer(tune: Voice, time: number, { heard, now }: Pulse, pace: number): void {
        assert(!tune.ended, 'the voice has already ended');
        assert(Number.isFinite(time), 'the time is not finite');
        assert(now >= heard, 'the current time is before the sound');
        assert(pace >= 1, 'the playback rate is less than 1');

        const { cue, restarts, round } = this;
        const drift = time - cue.from - round * cue.every - tune.read_spot(heard);

        if (restarts >= RESTARTS_MOST) return;

        if (Math.abs(drift) > DRIFT_MOST) {
            this.restarts += 1;
            this.drop(now, FADE_HOLD);

            return;
        }

        const pull = Math.abs(drift) < DRIFT_LEAST ? 0 : drift * STEER;
        tune.steer(pace + clamp(pull, -STEER_MOST, STEER_MOST), now);
    }
}
