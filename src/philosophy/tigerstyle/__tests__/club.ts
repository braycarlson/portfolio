import { spyOn } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import type { Pair } from '@/philosophy/engine/vector';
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
        assert(now !== undefined, 'the property descriptor of now is missing');

        Object.defineProperty(this, 'currentTime', now);
    }

    public get now(): number {
        const now = Math.floor(this.time / BLOCK + 1e-6) * BLOCK;
        assert(now <= this.time + BLOCK, 'the audio time is more than 1 block ahead');

        return now;
    }

    public advance(seconds: number): void {
        assert(seconds >= 0, 'the number of seconds is negative');

        if (this.state !== 'running') return;

        this.time += seconds;

        const over = this.playing.filter(({ ends }) => ends <= this.time);
        this.playing = this.playing.filter((source) => !over.includes(source));

        for (const { onended } of over) onended?.();
    }

    public close(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

        this.state = 'closed';

        return Promise.resolve();
    }

    public createBuffer(sides: number, length: number, rate: number): FakeBuffer {
        assert(sides > 0, 'the number of channels is not positive');
        assert(length > 0, 'the length of the buffer is not positive');
        assert(rate > 0, 'the sample rate is not positive');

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
        assert(bytes.byteLength > 0, 'the audio data is empty');

        return Promise.resolve(new FakeBuffer(read_long(bytes)));
    }

    public resume(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

        this.state = 'running';

        return Promise.resolve();
    }

    public suspend(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');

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
        assert(context.state === 'running', 'the audio context is not running');
        assert(sound !== null, 'the sound is null');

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
        assert(now >= this.context.time, 'the page time is less than the audio time');

        return now;
    }

    public static async open(latency = 0.048): Promise<Evening> {
        assert(latency >= 0, 'the latency is negative');

        open_files();

        const context = new FakeContext();
        context.outputLatency = latency;
        const house = await Clips.load(context as unknown as AudioContext, { address, table });
        const evening = new Evening(context, new Sound(context as unknown as AudioContext, house));
        await evening.keep(HOUSE, { address, table });

        return evening;
    }

    public list_played(): readonly Played[] {
        assert(this.books.size > 0, 'the map of recordings is empty');

        const sung = this.context.sung.filter(({ source }) => source.stops > source.begins);

        return sung.map(({ asked, source, way }) => {
            const { buffer } = source;
            assert(buffer !== null, 'the buffer of the source is null');

            const book = this.books.get(buffer.duration);
            assert(book !== undefined, 'the recording of the buffer is unknown');

            const found = Object.entries(book.table).find(([, { from, long }]) => (
                source.from >= from - 1e-6 && source.from < from + long
            ));
            assert(found !== undefined, 'no clip contains the start offset of the source');

            const [name, clip] = found;
            const begins = source.find_when(clip.from + clip.lead);

            return { asked, begins, clip, name, page: book.page, source, way };
        });
    }

    public stay(pass: Pass): readonly Seen[] {
        assert(pass.seconds >= 0, 'the number of seconds is negative');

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
        assert(visit.id.length > 0, 'the page id is empty');
        assert(visit.seconds > 0, 'the duration of the visit is not positive');
        assert(visit.step >= 0, 'the step index is negative');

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
        assert(page.length > 0, 'the page id is empty');
        assert(source.address.length > 0, 'the address of the recording is empty');

        const { duration } = await this.context
            .decodeAudioData(await Bun.file(source.address).arrayBuffer());
        this.books.set(duration, { page, table: source.table });
    }
}

function is_between(time: number, [from, until]: Pair): boolean {
    assert(time >= 0, 'the time is negative');
    assert(from <= until, 'the start of the range is after its end');

    return time >= from && time < until;
}

export function read_long(bytes: ArrayBuffer): number {
    assert(bytes.byteLength > HEADER, 'the audio data is not longer than the header');

    const view = new DataView(bytes);
    const places = Array.from({ length: HEADER }, (_, index) => index);
    const mark = places.find((place) => view.getUint32(place) >>> 8 === LONG_MARK);
    assert(mark !== undefined, 'the audio data has no duration element');

    const long = view.getFloat64(mark + 3) / 1000;
    assert(long > 1, 'the recording is not longer than 1 second');

    return long;
}

export function read_loud(way: readonly FakeNode[], time: number): number {
    assert(way.length > 0, 'the path of audio nodes is empty');
    assert(time >= 0, 'the time is negative');

    const loud = way.reduce((level, { gain }) => level * gain.read_at(time), 1);
    assert(loud >= 0, 'the total gain is negative');

    return loud;
}
