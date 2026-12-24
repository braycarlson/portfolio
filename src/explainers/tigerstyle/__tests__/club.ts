import { spyOn } from 'bun:test';
import { create_random } from '@/explainers/engine/random';
import type { Pair } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { load_program } from '../scenes/programs';
import { Clips, type ClipEntry, type ClipSource } from '../sound/clips';
import { Sound } from '../sound/sound';
import { FRAME } from './chance';
import { FakeBuffer, FakeGuard, FakeNode, FakeSource } from './desk';
import { open_files } from './fakes';
import address from '../sound/house.webm?url';
import table from '../sound/house.json';
import type { Moment } from '../sound/cue';

const BLOCK = 0.01;
const FRAME_SECONDS_MAX = 0.05;
const HANG = 2;
const HEADER = 400;
const HOUSE = 'house';
const LEAVE_SECONDS = 0.45;
const LONG_MARK = 0x448988;
const RATE = 48000;
const STAMP_FROM = 5000;
const WAIT = 2.5;

interface Book {
    readonly page: string;
    readonly table: Readonly<Record<string, ClipEntry>>;
}

export interface Played {
    readonly asked: number;
    readonly begins: number;
    readonly clip: ClipEntry;
    readonly name: string;
    readonly page: string;
    readonly source: FakeSource;
    readonly way: readonly FakeNode[];
}

export interface Seen {
    readonly at: number;
    readonly moment: Moment;
}

export interface Pass {
    readonly frame?: number;
    readonly frozen?: Pair;
    readonly hangs?: number;
    readonly seconds: number;
    readonly unplugged?: Pair;
}

export interface Visit extends Pass {
    readonly id: string;
    readonly lost?: boolean;
    readonly step: number;
    readonly still?: boolean;
}

interface Sung {
    readonly asked: number;
    readonly source: FakeSource;
    readonly way: readonly FakeNode[];
}

export class FakeContext {
    public readonly baseLatency = 0.01;
    public readonly destination: FakeNode;
    public outputLatency = 0.048;
    public readonly sampleRate = RATE;
    public state: AudioContextState = 'running';
    public readonly sung: Sung[] = [];
    public time = 0;
    private playing: readonly FakeSource[] = [];

    constructor() {
        this.destination = new FakeNode(this);

        const now = Object.getOwnPropertyDescriptor(FakeContext.prototype, 'now');
        assert(now !== undefined, 'the sound has a time');

        Object.defineProperty(this, 'currentTime', now);
    }

    public get now(): number {
        const now = Math.floor(this.time / BLOCK + 1e-6) * BLOCK;
        assert(now <= this.time + BLOCK, 'the sound is not ahead of itself');

        return now;
    }

    public advance(seconds: number): void {
        assert(seconds >= 0, 'time ran backwards');

        if (this.state !== 'running') return;

        this.time += seconds;

        const over = this.playing.filter(({ ends }) => ends <= this.time);
        this.playing = this.playing.filter((source) => !over.includes(source));

        for (const { onended } of over) onended?.();
    }

    public close(): Promise<void> {
        assert(this.state !== 'closed', 'the sound is switched off for good');

        this.state = 'closed';

        return Promise.resolve();
    }

    public createAnalyser(): FakeNode {
        return new FakeNode(this);
    }

    public createBuffer(sides: number, length: number, rate: number): FakeBuffer {
        assert(sides > 0, 'a recording has at least one side');
        assert(length > 0, 'the recording is empty');
        assert(rate > 0, 'the sound has no speed');

        return new FakeBuffer(length / rate);
    }

    public createBufferSource(): FakeSource {
        return new FakeSource(this, (source) => {
            this.playing = [...this.playing, source];
            this.sung.push({ asked: this.now, source, way: source.list_way() });
        });
    }

    public createConvolver(): FakeNode {
        return new FakeNode(this);
    }

    public createDynamicsCompressor(): FakeGuard {
        return new FakeGuard(this);
    }

    public createGain(): FakeNode {
        return new FakeNode(this);
    }

    public decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
        assert(bytes.byteLength > 0, 'the recording is empty');

        return Promise.resolve(new FakeBuffer(read_long(bytes)));
    }

    public resume(): Promise<void> {
        assert(this.state !== 'closed', 'the sound is switched off for good');

        this.state = 'running';

        return Promise.resolve();
    }

    public suspend(): Promise<void> {
        assert(this.state !== 'closed', 'the sound is switched off for good');

        this.state = 'suspended';

        return Promise.resolve();
    }
}

export class Evening {
    public readonly context: FakeContext;
    public readonly sound: Sound;
    private away = 0;
    private readonly books = new Map<number, Book>();
    private readonly chance = create_random(17);
    private here: Moment;

    constructor(context: FakeContext, sound: Sound) {
        assert(context.state === 'running', 'the evening has begun');
        assert(sound !== null, 'the club has no sound');

        this.context = context;
        this.here = {
            clock: 0,
            id: '',
            leaving: true,
            since: 0,
            started: 0,
            step: 0,
            still: false,
            world: 0,
        };
        this.sound = sound;
        spyOn(performance, 'now').mockImplementation(() => STAMP_FROM + this.now * 1000);
    }

    private get now(): number {
        const now = this.context.time + this.away;
        assert(now >= this.context.time, 'the page is not behind the sound card');

        return now;
    }

    public static async open(latency = 0.048): Promise<Evening> {
        assert(latency >= 0, 'a sound is heard after it is played');

        open_files();

        const context = new FakeContext();
        context.outputLatency = latency;
        const house = await Clips.load(context as unknown as AudioContext, { address, table });
        const evening = new Evening(context, new Sound(context as unknown as AudioContext, house));
        await evening.keep(HOUSE, { address, table });

        return evening;
    }

    public list_played(): readonly Played[] {
        const sung = this.context.sung.filter(({ source }) => source.stops > source.begins);
        const played = sung.map(({ asked, source, way }) => {
            const { buffer } = source;
            assert(buffer !== null, 'a recording is played');

            const book = this.books.get(buffer.duration);
            assert(book !== undefined, 'nobody knows this recording');

            const found = Object.entries(book.table).find(([, { from, long }]) => (
                source.from >= from - 1e-6 && source.from < from + long
            ));
            assert(found !== undefined, 'nobody knows this clip');

            const [name, clip] = found;
            const begins = source.find_when(clip.from + clip.lead);

            return { asked, begins, clip, name, page: book.page, source, way };
        });
        assert(played.length === sung.length, 'every sound is written down');

        return played;
    }

    public stay(pass: Pass): readonly Seen[] {
        assert(pass.seconds >= 0, 'time ran backwards');

        const { frame = FRAME, frozen = [0, 0], hangs = -1, unplugged = [0, 0] } = pass;
        const ends = this.now + pass.seconds;
        const seen: Seen[] = [];

        while (this.now < ends) {
            this.sound.follow(this.here);
            seen.push({ at: this.context.time, moment: this.here });

            const { since, started, step, world } = this.here;
            const stuck = Math.abs(since - hangs) < frame / 2;
            const real = stuck ? HANG : frame * (0.8 + 0.4 * this.chance());
            const spent = Math.min(real, FRAME_SECONDS_MAX);

            if (is_between(since, unplugged)) this.away += real;
            else this.context.advance(real);

            const stands = is_between(since, frozen);
            const wait = step === 0 ? WAIT : 0;
            this.here = {
                ...this.here,
                clock: Math.max(0, Math.min(started + spent - wait, since + spent)),
                since: since + spent,
                started: started + spent,
                world: stands ? world : world + spent,
            };
        }

        return seen;
    }

    public async visit(visit: Visit): Promise<readonly Seen[]> {
        assert(visit.id.length > 0, 'a page has a name');
        assert(visit.seconds > 0, 'a visit takes time');
        assert(visit.step >= 0, 'the steps are counted from zero');

        const { id, lost = false, step, still = false } = visit;
        const { source } = await load_program(id);
        await this.keep(id, source);

        if (!lost) await this.sound.prepare(id);

        const arrives = id !== this.here.id;

        if (arrives) {
            this.here = { ...this.here, leaving: true };
            this.stay({ ...visit, seconds: this.here.id === '' ? 0 : LEAVE_SECONDS });
            this.here = { ...this.here, clock: 0, id, leaving: false, started: 0 };
        }

        this.here = { ...this.here, clock: 0, since: 0, step, still };

        return this.stay(visit);
    }

    private async keep(page: string, source: ClipSource): Promise<void> {
        assert(page.length > 0, 'a page has a name');
        assert(source.address.length > 0, 'a recording has an address');

        const { duration } = await this.context
            .decodeAudioData(await Bun.file(source.address).arrayBuffer());
        this.books.set(duration, { page, table: source.table });
    }
}

function is_between(time: number, [from, until]: Pair): boolean {
    assert(time >= 0, 'time ran backwards');
    assert(from <= until, 'something begins before it ends');

    return time >= from && time < until;
}

export function read_long(bytes: ArrayBuffer): number {
    assert(bytes.byteLength > HEADER, 'the recording is empty');

    const view = new DataView(bytes);
    const places = Array.from({ length: HEADER }, (_, index) => index);
    const mark = places.find((place) => view.getUint32(place) >>> 8 === LONG_MARK);
    assert(mark !== undefined, 'the recording does not say how long it is');

    const long = view.getFloat64(mark + 3) / 1000;
    assert(long > 1, 'the recording is longer than a second');

    return long;
}

export function read_loud(way: readonly FakeNode[], time: number): number {
    assert(way.length > 0, 'the sound goes nowhere');
    assert(time >= 0, 'the sound has a time');

    const loud = way.reduce((level, { gain }) => level * gain.read_at(time), 1);
    assert(loud >= 0, 'a sound is loud or silent');

    return loud;
}
