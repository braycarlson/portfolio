import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Moment } from '../engine/moment';
import type { Now } from '../engine/watch';
import { Clips, type Clip } from './clips';
import { cut_walls, Desk } from './desk';
import type { Library } from './library';
import { Observer } from './observer';
import {
    find_place,
    find_room,
    HALLS,
    is_tuned,
    type PlaceName,
    type TouchName,
} from './score';
import type { Flow, FlowName, Strike } from './strikes';
import { Voice } from './voice';

const DRIFTS = 0.04;
const FADE_AIR = 2.4;
const FADE_FLOW = 0.4;
const FADE_REST = 0.35;
const FADE_WAKE = 0.9;
const GOLDEN = 0.618034;
const MOVES = 0.12;
const REST_LONG = 1.2;
const VOICES_MOST = 28;

export interface Sight {
    readonly id: string;
    readonly moment: Moment;
    readonly now: Now;
}

interface Recorded {
    readonly clips: Clips;
    readonly walls: AudioBuffer;
}

interface Scenery {
    readonly air: Voice;
    readonly clips: Clips;
    readonly hall: GainNode;
    readonly place: PlaceName;
}

export class Sound {
    private awake = false;
    private calls = 0;
    private readonly context: AudioContext;
    private counted = 0;
    private readonly desk: Desk;
    private readonly effects: Clips;
    private readonly flows = new Map<FlowName, Voice>();
    private id = '';
    private readonly library: Library;
    private readonly loading = new Map<PlaceName, Promise<void>>();
    private observer = new Observer();
    private readonly places = new Map<PlaceName, Recorded>();
    private scenery: Scenery | null = null;
    private readonly turns = new Map<string, number>();
    private voices: readonly Voice[] = [];

    constructor(context: AudioContext, effects: Clips, library: Library) {
        assert(context.sampleRate > 0, 'the sound has no speed');
        assert(effects.find('tap').length > 0, 'the effects are empty');
        assert(Object.keys(library.places).length > 0, 'nothing is recorded anywhere');

        this.context = context;
        this.desk = new Desk(context);
        this.effects = effects;
        this.library = library;
    }

    public static async open(context: AudioContext, library: Library): Promise<Sound> {
        assert(context.sampleRate > 0, 'the sound has no speed');
        assert(library.effects.address.length > 0, 'the effects have an address');

        return new Sound(context, await Clips.load(context, library.effects), library);
    }

    public async close(): Promise<void> {
        assert(this.context.sampleRate > 0, 'the sound has no speed');

        this.awake = false;
        this.calls += 1;

        if (this.context.state !== 'closed') await this.context.close();
    }

    public follow({ id, moment, now }: Sight): void {
        assert(id.length > 0, 'a page has a name');
        assert(moment.sprites.length > 0, 'nobody is there');
        assert(now.clock >= 0, 'the step has not begun');

        if (!this.awake) return;
        if (this.context.state !== 'running') return;

        if (id !== this.id) this.observer = new Observer();

        this.id = id;
        this.travel(find_place(id));

        const { flows, strikes } = this.observer.follow(moment, now);

        for (const flow of flows) this.sustain(flow);
        for (const strike of strikes) this.strike(strike);
    }

    public keep(ids: readonly string[]): void {
        assert(ids.length > 0, 'the visitor is nowhere');

        const near = new Set(ids.map(find_place));

        for (const place of this.places.keys()) {
            if (near.has(place)) continue;

            this.loading.delete(place);
            this.places.delete(place);
        }

        assert(this.places.size <= near.size, 'a place far away is kept');
    }

    public async prepare(id: string): Promise<void> {
        assert(id.length > 0, 'a page has a name');

        const place = find_place(id);
        const loading = this.loading.get(place) ?? this.load(place);
        this.loading.set(place, loading);

        try {
            await loading;
        } catch (error) {
            this.loading.delete(place);

            throw error;
        }
    }

    public read_glow(): number {
        return this.awake ? this.desk.read_glow() : 0;
    }

    public async rest(): Promise<void> {
        assert(REST_LONG > FADE_REST, 'the sound is not cut, it is faded');

        if (this.context.state === 'closed') return;

        this.awake = false;
        this.calls += 1;
        this.desk.rest(FADE_REST);

        const { calls } = this;
        await wait(REST_LONG);

        if (calls !== this.calls) return;

        this.cut();
        await this.context.suspend();
    }

    public touch(name: TouchName): void {
        assert(name.length > 0, 'a touch has a name');

        const takes = this.effects.find(name);
        assert(takes.length > 0, `nobody recorded ${name}`);

        if (!this.awake) return;

        this.say(this.choose(name, takes), { hand: true, level: 1, pan: 0, rate: 1, room: 0 });
    }

    public async wake(): Promise<void> {
        assert(FADE_WAKE > 0, 'the sound is not switched, it is faded');

        const { state } = this.context;

        if (state === 'closed') return;

        if (!this.awake) {
            this.awake = true;
            this.calls += 1;
            this.desk.wake(FADE_WAKE);
        }

        if (state !== 'running') await this.context.resume();
    }

    private choose(name: string, takes: readonly Clip[]): Clip {
        assert(name.length > 0, 'a sound has a name');
        assert(takes.length > 0, `nobody recorded ${name}`);

        const last = this.turns.get(name) ?? -1;
        const skips = Math.floor(this.draw() * Math.max(takes.length - 1, 0));
        const turn = (last + 1 + skips) % takes.length;
        this.turns.set(name, turn);
        assert(takes.length < 2 || turn !== last, 'the same take is heard twice in a row');

        return at(takes, turn);
    }

    private cut(): void {
        const { flows, scenery, voices } = this;
        const all = [...flows.values(), ...voices, ...(scenery ? [scenery.air] : [])];

        for (const voice of all) voice.cut();

        this.flows.clear();
        this.id = '';
        this.scenery = null;
        this.voices = [];
        scenery?.hall.disconnect();
        assert(all.every(({ ended }) => ended), 'some sound goes on');
    }

    private draw(): number {
        this.counted = (this.counted + GOLDEN) % 1;
        assert(this.counted >= 0, 'the share is negative');
        assert(this.counted < 1, 'the share is more than all');

        return this.counted;
    }

    private find_takes(name: string): readonly Clip[] {
        assert(name.length > 0, 'a sound has a name');

        const near = this.scenery?.clips.find(name) ?? [];
        const takes = near.length > 0 ? near : this.effects.find(name);
        assert(takes.every(({ long }) => long > 0), `${name} is silent`);

        return takes;
    }

    private async load(place: PlaceName): Promise<void> {
        assert(place in this.library.places, `nobody recorded the ${place}`);

        const clips = await Clips.load(this.context, this.library.places[place]);
        const walls = cut_walls(this.context, at(clips.find('room'), 0));
        this.places.set(place, { clips, walls });
        assert(clips.find('air').length === 1, 'the place has no air');
    }

    private say(clip: Clip, { hand, level, pan, rate, room }: Way): void {
        assert(clip.long > 0, 'nobody hears an empty clip');
        assert(typeof hand === 'boolean', 'the visitor makes the sound, or the world does');
        assert(level > 0, 'nobody hears a silent sound');
        assert(Math.abs(pan) <= 1, 'the sound comes from outside of the picture');
        assert(rate > 0, 'a sound moves forwards');
        assert(room >= 0, 'the walls hear a sound or they do not');

        this.voices = this.voices.filter(({ ended }) => !ended);

        if (this.voices.length >= VOICES_MOST) return;

        this.voices = [...this.voices, new Voice(this.context, {
            clip,
            fade: 0,
            level,
            loops: false,
            pan,
            rate,
            room,
            share: 0,
        }, {
            floor: hand ? this.desk.hand : this.desk.floor,
            hall: this.scenery?.hall ?? null,
        })];
    }

    private strike({ level, name, note, pan }: Strike): void {
        assert(level > 0, 'nobody hears a silent sound');
        assert(name.length > 0, 'a sound has a name');
        assert(note === null || note >= 0, 'the notes are counted from zero');
        assert(Math.abs(pan) <= 1, 'the sound comes from outside of the picture');

        const takes = this.find_takes(name);

        if (takes.length === 0) return;

        const clip = note === null ? this.choose(name, takes) : at(takes, note % takes.length);
        const rate = is_tuned(name) ? 1 : 1 + (this.draw() * 2 - 1) * DRIFTS;
        this.say(clip, { hand: false, level, pan, rate, room: find_room(name, false) });
    }

    private sustain({ level, name, pan }: Flow): void {
        assert(level >= 0, 'a sound is loud or silent');
        assert(level <= 1, 'the sound is too loud');
        assert(name.length > 0, 'a sound has a name');
        assert(Math.abs(pan) <= 1, 'the sound comes from outside of the picture');

        const voice = this.flows.get(name);

        if (level === 0) {
            voice?.stop(FADE_FLOW);
            this.flows.delete(name);

            return;
        }

        if (voice) {
            voice.move(level, pan, MOVES);

            return;
        }

        const clip = this.find_takes(name)[0];

        if (!clip) return;

        this.flows.set(name, new Voice(this.context, {
            clip,
            fade: FADE_FLOW,
            level,
            loops: true,
            pan,
            rate: 1,
            room: find_room(name, true),
            share: this.draw(),
        }, { floor: this.desk.floor, hall: this.scenery?.hall ?? null }));
    }

    private travel(place: PlaceName): void {
        assert(place in this.library.places, `nobody recorded the ${place}`);

        if (this.scenery?.place === place) return;

        for (const voice of this.flows.values()) voice.stop(FADE_FLOW);

        this.flows.clear();
        this.scenery?.air.stop(FADE_AIR);
        this.scenery?.hall.disconnect();
        this.scenery = null;

        const recorded = this.places.get(place);

        if (!recorded) return;

        const { clips, walls } = recorded;

        const air = new Voice(this.context, {
            clip: at(clips.find('air'), 0),
            fade: FADE_AIR,
            level: 1,
            loops: true,
            pan: 0,
            rate: 1,
            room: 0,
            share: this.draw(),
        }, { floor: this.desk.floor, hall: null });

        const hall = this.desk.open_hall(walls, HALLS[place]);
        this.scenery = { air, clips, hall, place };
        assert(!air.ended, 'the air of the place is heard');
    }
}

interface Way {
    readonly hand: boolean;
    readonly level: number;
    readonly pan: number;
    readonly rate: number;
    readonly room: number;
}

function wait(seconds: number): Promise<void> {
    assert(seconds >= 0, 'a wait goes forwards');

    return new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });
}
