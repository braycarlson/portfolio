import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { load_program } from '../scenes/programs';
import { Clips, type ClipSource } from './clips';
import { Delays } from './delay';
import { Desk } from './desk';
import house_address from './house.webm?url';
import house_table from './house.json';
import { Part } from './part';
import { PulseReader } from './pulse';
import { Voice } from './voice';
import type { Cue, Moment, Sheet } from './cue';

export interface Program {
    readonly sheet: Sheet;
    readonly source: ClipSource;
}

interface Loaded {
    readonly clips: Clips;
    readonly sheet: Sheet;
}

interface Turn {
    readonly id: string;
    readonly leaving: boolean;
    readonly step: number;
}

export type Touch = 'lift' | 'needle' | 'sweep' | 'tap';

const FADE_GONE = 0.02;
const FADE_LEAVE = 0.6;
const FADE_REST = 0.35;
const FADE_STEP = 0.45;
const FADE_WAKE = 0.06;
const HOUSE: ClipSource = Object.freeze({ address: house_address, table: house_table });
const LOADED_MOST = 3;
const NOWHERE: Turn = Object.freeze({ id: '', leaving: true, step: 0 });
const TAIL_LONG = 2.2;
const TOUCHES: Readonly<Record<Touch, readonly string[]>> = Object.freeze({
    lift: ['lift'],
    needle: ['needle'],
    sweep: ['sweep-1', 'sweep-2'],
    tap: ['tap-1', 'tap-2', 'tap-3', 'tap-4'],
});

export class Sound {
    private awake = false;
    private calls = 0;
    private readonly context: AudioContext;
    private readonly delays = new Delays();
    private readonly desk: Desk;
    private gone: readonly Part[] = [];
    private readonly house: Clips;
    private readonly loaded = new Map<string, Loaded>();
    private readonly loading = new Map<string, Promise<void>>();
    private parts: readonly Part[] = [];
    private readonly reader = new PulseReader();
    private touched = 0;
    private turned = NOWHERE;

    constructor(context: AudioContext, house: Clips) {
        assert(context.state !== 'closed', 'the audio context is closed');
        assert(house !== null, 'the house recording is null');

        const room = house.find('room');
        assert(room !== null, 'the house recording has no room clip');

        this.context = context;
        this.desk = new Desk(context, room);
        this.house = house;
    }

    public static async open(context: AudioContext): Promise<Sound> {
        assert(context.state !== 'closed', 'the audio context is closed');

        void Promise.allSettled([context.resume()]);

        try {
            return new Sound(context, await Clips.load(context, HOUSE));
        } catch (error) {
            await context.close();

            throw error;
        }
    }

    public async close(): Promise<void> {
        assert(this.context.state !== 'closed', 'the audio context is closed');

        this.awake = false;
        this.calls += 1;
        await this.context.close();
    }

    public follow(moment: Moment): void {
        assert(moment.since >= 0, 'the elapsed time is negative');

        if (!this.awake) return;
        if (this.context.state !== 'running') return;

        const pulse = this.reader.read(this.context, performance.now());

        if (pulse === null) {
            if (this.parts.length > 0) this.cut();

            return;
        }

        const { id, leaving, step } = moment;
        const here = { id, leaving: leaving || !this.loaded.has(id), step };
        const same = (Object.keys(here) as (keyof Turn)[])
            .every((key) => here[key] === this.turned[key]);

        if (!same) {
            this.delays.begin(moment, pulse);
            this.turn(here, moment.still, pulse.now);
        }

        for (const part of this.parts) {
            part.follow(moment, pulse, this.delays.read(part.clock, pulse.now));
        }

        for (const part of this.gone) if (part.quiet) part.close();

        this.gone = this.gone.filter((part) => !part.quiet);
    }

    public async prepare(id: string): Promise<void> {
        assert(id.length > 0, 'the page id is empty');

        const loading = this.loading.get(id) ?? this.load(id);
        this.loading.set(id, loading);

        try {
            await loading;
        } catch (error) {
            this.loading.delete(id);

            throw error;
        }
    }

    public async rest(): Promise<void> {
        if (this.context.state === 'closed') return;

        this.awake = false;
        this.calls += 1;
        this.desk.fade(0, FADE_REST);

        const { calls } = this;
        await wait(FADE_REST);

        if (calls !== this.calls) return;

        this.cut();
        await wait(TAIL_LONG);

        if (calls === this.calls) await this.context.suspend();
    }

    public touch(touch: Touch): void {
        assert(touch.length > 0, 'the touch name is empty');

        const { context, desk, house, touched } = this;
        const names = TOUCHES[touch];
        const clip = house.find(at(names, touched % names.length));
        assert(clip !== null, `the recording has no clip for the touch ${touch}`);

        if (!this.awake) return;

        const hand = new Voice(context, clip, {
            fade: 0,
            from: -clip.lead,
            level: 1,
            loops: false,
            until: Infinity,
            when: context.currentTime,
        }, desk.floor);
        this.touched += 1;
        assert(!hand.ended, 'the voice has already ended');
    }

    public async wake(): Promise<void> {
        const running = this.context.state === 'running';

        if (this.awake) {
            if (running) return;
        }

        this.awake = true;
        this.calls += 1;
        this.desk.fade(1, FADE_WAKE);
        await this.context.resume();
    }

    private cut(): void {
        this.gone = [...this.gone, ...this.parts];
        this.parts = [];
        this.turned = NOWHERE;

        for (const part of this.gone) part.leave(this.context.currentTime, FADE_GONE);
    }

    private find_source(name: string, { clips }: Loaded): Clips {
        assert(name.length > 0, 'the clip name is empty');
        assert(clips !== null, 'the recording of the page is null');

        return clips.find(name) ? clips : this.house;
    }

    private async load(id: string): Promise<void> {
        assert(id.length > 0, 'the page id is empty');

        const { sheet, source } = await load_program(id);
        const clips = await Clips.load(this.context, source);
        this.loaded.set(id, { clips, sheet });

        for (const old of this.loaded.keys()) {
            if (this.loaded.size <= LOADED_MOST) break;
            if (old === this.turned.id) continue;

            this.loaded.delete(old);
            this.loading.delete(old);
        }
    }

    private turn(here: Turn, still: boolean, now: number): void {
        assert(here.step >= 0, 'the step index is negative');
        assert(typeof still === 'boolean', 'the still flag is not a boolean');
        assert(now >= 0, 'the audio time is negative');

        const page = here.leaving ? null : this.loaded.get(here.id) ?? null;
        const before = this.parts;
        this.turned = here;
        this.parts = page
            ? this.read_cues(at(page.sheet, here.step), still)
                .map((cue) => this.renew(cue, this.find_source(at(cue.clips, 0), page), now))
            : before.filter((part) => part.is_room_tone(this.house));

        const gone = before.filter((part) => !this.parts.includes(part));
        this.gone = [...this.gone, ...gone];

        for (const part of gone) part.leave(now, here.leaving ? FADE_LEAVE : FADE_STEP);
    }

    private read_cues(cues: readonly Cue[], still: boolean): readonly Cue[] {
        assert(cues.length > 0, 'the list of cues is empty');
        assert(typeof still === 'boolean', 'the still flag is not a boolean');

        return still ? cues.filter(({ kind }) => kind !== 'effect') : cues;
    }

    private renew(cue: Cue, source: Clips, now: number): Part {
        assert(cue.name.length > 0, 'the cue name is empty');
        assert(source !== null, 'the recording is null');
        assert(now >= 0, 'the audio time is negative');

        const found = this.parts.find((part) => part.fits(cue, source));

        if (!found) return new Part(cue, source, this.desk);

        found.renew(cue, now);

        return found;
    }
}

function wait(seconds: number): Promise<void> {
    assert(seconds >= 0, 'the wait time is negative');

    return new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });
}
