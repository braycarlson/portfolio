import { afterEach, describe, expect, spyOn, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { answer_media, close_browser, DEVICES } from '@/composables/__tests__/browser';
import { QUERY_HANDHELD } from '@/philosophy/engine/renderer';
import { Stage } from '@/philosophy/engine/stage';
import { TILE_KINDS } from '@/philosophy/engine/tiles';
import { at, type Pair } from '@/philosophy/engine/vector';
import { find_source } from '../scenes';
import { LAPTOP, layout_of } from './layouts';
import type { Layout } from '@/philosophy/engine/framing';
import type {
    Gpu,
    Layer,
    Program,
    ProgramLink,
    ProgramSource,
    Target,
    Uniforms,
} from '@/philosophy/engine/gpu';

const ENDING_FRAMES = 120;
const FRAME_MS = 1000 / 60;
const FRAMES_MOST = 200;
const LATE_SHARE = 0.9;
const LAYOUT = layout_of(LAPTOP);
const MEGAPIXEL = 1e6;
const OTHER_PAGE = 3;
const PAGE = 1;
const PAGE_SHORT = 0;
const REST_FRAMES = 40;
const SLOW_MS = 80;
const SMALL: Pair = Object.freeze([300, 200] as const);
const SMALLER: Pair = Object.freeze([800, 500] as const);
const SOFTWARE_SHARE = 0.2;
const WHOLE: Pair = Object.freeze([LAYOUT.width, LAYOUT.height] as const);

const COMPUTER = Object.freeze({
    busy: false,
    hidden: false,
    media: DEVICES.computer,
    mobile: false,
    price: 0,
    still: false,
});

const PHONE = Object.freeze({
    ...COMPUTER,
    media: DEVICES.phone,
    mobile: true,
});

type Frame = (now: number) => void;

interface Curtain {
    readonly opacity: Pair;
}

interface Device {
    readonly busy: boolean;
    readonly hidden: boolean;
    readonly media: readonly string[];
    readonly mobile: boolean;
    readonly price: number;
    readonly software?: boolean;
    readonly still: boolean;
}

class FakeGpu {
    public broken = false;
    public readonly busy: boolean;
    public created = 0;
    public dropped = 0;
    public readonly gl = new Proxy({}, { get: this.read_name.bind(this) });
    public readonly kinds = new Set<number>();
    public readonly light = 1;
    public readonly marks: number[] = [];
    public readonly mobile: boolean;
    public readonly sizes: Pair[] = [];
    public readonly software: boolean;
    public spent = 0;

    public readonly blend = run_now;
    public readonly cover = run_now;
    public readonly dispose = ignore;
    public readonly drop_view = ignore;
    public readonly write_depth = run_now;

    private built = Infinity;
    private into: Target['textures'] = [];
    private lost = false;
    private readonly price: number;
    private readonly sources: string[] = [];

    constructor({ busy, mobile, price, software = false }: Device) {
        assert(typeof busy === 'boolean', 'a browser stops for a program or it does not');
        assert(typeof mobile === 'boolean', 'the chip is made for phones or it is not');
        assert(price >= 0, 'nobody is paid for a picture');
        assert(typeof software === 'boolean', 'there is a graphics chip or there is none');

        this.busy = busy;
        this.mobile = mobile;
        this.price = price;
        this.software = software;
    }

    private is_lost(): boolean {
        return this.lost;
    }

    private read_name(chip: object, name: string | symbol): unknown {
        assert(Object.keys(chip).length === 0, 'the chip knows nothing on its own');
        assert(typeof name === 'string', 'WebGL is asked by name');

        if (name === 'isContextLost') return this.is_lost.bind(this);
        return name === name.toUpperCase() ? 1 : create_nothing;
    }

    public get ordered(): number {
        return this.sources.length;
    }

    public build(): void {
        this.built = Infinity;
    }

    public create_target(width: number, height: number, layers: readonly Layer[]): Target {
        assert(Math.min(width, height) > 0, 'a target has at least one pixel');
        assert(layers.length > 0, 'a target has at least one texture');

        this.created += 1;

        return { buffer: {}, height, textures: layers.map(create_nothing), width };
    }

    public create_view(target: Target, index: number): Target {
        assert(target.buffer !== null, 'there is nothing to view');
        assert(index >= 0, 'the textures are counted from zero');

        return { ...target, buffer: {}, textures: [at(target.textures, index)] };
    }

    public drop_target({ textures }: Target): void {
        assert(textures.length > 0, 'there is nothing to drop');
        assert(this.dropped < this.created, 'a target is dropped twice');

        this.dropped += 1;
    }

    public draw_into(target: Target | null): void {
        assert(target?.textures.length !== 0, 'the target is empty');

        this.into = target?.textures ?? [];
    }

    public finish(link: ProgramLink): Program {
        assert(this.is_linked(link), 'the program is not built yet');

        const slot = { name: 'u_time', place: {}, sent: new Float32Array(), type: 1 };

        return { handle: link.handle, slots: [slot] };
    }

    public is_linked({ handle }: ProgramLink): boolean {
        assert(handle !== null, 'there is no program to ask about');
        assert(!this.broken, 'the browser can not tell what is built');

        return Number(Reflect.get(handle, 'index')) < this.built;
    }

    public is_past(): boolean {
        return this.sizes.length > 0;
    }

    public link({ fragment, vertex }: ProgramSource): ProgramLink {
        assert(fragment !== vertex, 'one shader can not do the work of both');

        const index = this.sources.length;
        this.sources.push(`${vertex}\n${fragment}`);

        return { done: {}, handle: { index }, shaders: [] };
    }

    public lose(): void {
        this.broken = true;
        this.lost = true;
    }

    public mark(): WebGLSync {
        return {};
    }

    public async settle(): Promise<void> {
        assert(this.spent >= 0, 'the clock ran backwards');
    }

    public stall(): void {
        this.built = this.sources.length;
    }

    public use({ handle }: Program, values: Uniforms): void {
        assert(handle !== null, 'there is no program to use');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const source = at(this.sources, Number(Reflect.get(handle, 'index')));

        const looped = Object.entries(values).filter(([name, value]) => (
            source.includes(` ${name};`) ? this.into.some((texture) => texture === value) : false
        ));

        assert(looped.length === 0, 'a program reads the texture that it draws into');

        const { u_kind: kind, u_pixel: pixel } = values;

        if (typeof kind === 'number') this.kinds.add(kind);
        if (this.into.length > 0) return;

        assert(Array.isArray(pixel), 'the last step does not know the size of the picture');

        const [width, height] = pixel.map((wide: number) => Math.round(2 / wide));
        this.sizes.push([Number(width), Number(height)]);
        this.spent += this.price * Number(width) * Number(height) / MEGAPIXEL;
    }

    public wait(): void {
        assert(this.spent >= 0, 'the clock ran backwards');

        this.marks.push(this.sizes.length);
    }
}

class FakeWindow {
    public readonly canvas = Object.assign(new EventTarget(), {
        animate: this.fade.bind(this),
        'clientHeight': LAYOUT.height,
        'clientWidth': LAYOUT.width,
        height: 150,
        'isConnected': true,
        width: 300,
    });

    public ends = 0;
    public readonly failures: unknown[] = [];
    public readonly gpu: FakeGpu;
    public reloads = 0;
    public readonly stage: Stage;
    public timed = 0;
    public tried = 0;
    public weight = 0;

    private curtain = { cancel: ignore, 'playState': 'finished' };
    private readonly frames: Frame[] = [];
    private readonly handheld: boolean;
    private now = 0;
    private rising = false;
    private readonly seen: (() => void)[] = [];
    private shown = 0;

    constructor(pages: readonly number[], device: Device) {
        assert(pages.length > 0, 'there is nothing to show');
        assert(device.price >= 0, 'a picture takes time or none');

        const { canvas, frames, seen } = this;
        const gpu = new FakeGpu(device);
        this.gpu = gpu;
        this.handheld = device.mobile || answer_media(QUERY_HANDHELD, device.media);

        class FakeResizeObserver {
            public readonly disconnect = ignore;
            public readonly observe = ignore;

            constructor(notice: () => void) {
                seen.push(notice);
            }
        }

        const page = { 'documentElement': new EventTarget(), hidden: device.hidden };
        spyOn(performance, 'now').mockImplementation(() => gpu.spent);
        vi.stubGlobal('ResizeObserver', FakeResizeObserver);
        vi.stubGlobal('addEventListener', ignore);
        vi.stubGlobal('devicePixelRatio', 1);
        vi.stubGlobal('document', page);
        vi.stubGlobal('getComputedStyle', () => ({ opacity: '1' }));
        vi.stubGlobal('location', { reload: this.reload.bind(this) });
        vi.stubGlobal('matchMedia', (query: string) => answer(query, device));
        vi.stubGlobal('requestAnimationFrame', (frame: Frame) => frames.push(frame));

        this.stage = new Stage(gpu as unknown as Gpu, {
            canvas: canvas as unknown as HTMLCanvasElement,
            measure: read_layout,
            on_anchors: ignore,
            on_end: this.note_end.bind(this),
            on_fail: this.complain.bind(this),
            on_heard: ignore,
            on_played: ignore,
            on_wait: ignore,
            sources: pages.map(find_source),
        });
    }

    private complain(error: unknown): void {
        assert(error !== undefined, 'something went wrong without a reason');

        if (!this.gpu.broken) throw error;

        this.failures.push(error);
    }

    private fade({ opacity }: Curtain, { duration }: { duration: number }): object {
        assert(opacity.every((share) => share >= 0), 'nothing is darker than dark');
        assert(!this.handheld || duration === 0, 'a canvas that is half seen slows a phone');

        this.shown = at(opacity, 1);
        const rises = this.shown === 1 ? this.rising : false;
        this.curtain = { cancel: ignore, 'playState': rises ? 'running' : 'finished' };

        return this.curtain;
    }

    private note_end(): void {
        this.ends += 1;
    }

    private reload(): void {
        this.reloads += 1;
    }

    public async draw(frames: number): Promise<number> {
        assert(frames > 0, 'time does not stand still');
        assert(this.weight >= 0, 'a picture takes time or none');

        const { canvas, gpu } = this;
        let total = 0;

        for (let count = 0; count < frames; count += 1) {
            assert(this.frames.length === 1, 'the stage waits for one frame at a time');

            const before = gpu.sizes.length;
            const drawing = this.weight * canvas.width * canvas.height / MEGAPIXEL;
            this.now += Math.max(FRAME_MS, drawing);

            for (const frame of this.frames.splice(0)) frame(this.now);

            await Bun.sleep(0);

            const marks = gpu.marks.splice(0);
            const drawn = gpu.sizes.slice(before);
            const timed = Math.max(before, ...marks) - Math.min(...marks, gpu.sizes.length);

            if (marks.length > 0) drawn.splice(Math.min(...marks) - before, timed);

            this.timed += Math.max(0, timed);
            const sizes = drawn.map((size) => size.join());
            const whole = sizes.filter((size) => size === `${canvas.width},${canvas.height}`);
            const tried = sizes.length - whole.length;
            assert(whole.length <= 1, 'a picture is drawn once in a frame');
            assert(tried === 0 || this.shown === 0, 'somebody sees a picture that is only tried');

            this.tried += tried;
            total += whole.length;
        }

        assert(total <= frames, 'a picture is drawn once in a frame');

        return total;
    }

    public hold_curtain(): void {
        assert(!this.rising, 'the curtain is held already');

        this.rising = true;
    }

    public release_curtain(): void {
        assert(this.rising, 'nobody holds the curtain');
        assert(this.curtain.playState === 'running', 'the curtain does not rise');

        this.curtain.playState = 'finished';
        this.rising = false;
    }

    public resize([width, height]: Pair): void {
        assert(Math.min(width, height) > 0, 'the window has a size');
        assert(this.seen.length === 1, 'nobody watches the window');

        this.canvas.clientHeight = height;
        this.canvas.clientWidth = width;

        for (const notice of this.seen) notice();
    }
}

function answer(query: string, { media, still }: Device): MediaQueryList {
    assert(query.startsWith('('), 'nothing is asked');
    assert(media.length === 2, 'a device hovers or not, and it points in some way');
    assert(typeof still === 'boolean', 'things may move or they may not');

    const wishes = still ? ['(prefers-reduced-motion: reduce)'] : [];
    const matches = answer_media(query, [...media, ...wishes]);

    return Object.assign(new EventTarget(), { matches }) as MediaQueryList;
}

function create_nothing(): object {
    return {};
}

function ignore(): void {
    return undefined;
}

function read_layout(): Layout {
    return LAYOUT;
}

function run_now(draw: () => void): void {
    assert(typeof draw === 'function', 'there is nothing to draw');

    draw();
}

describe.each<[string, Device]>([
    ['a computer', COMPUTER],
    ['a phone', PHONE],
])('a picture that stands still on %s', (_, device) => {
    afterEach(close_browser);

    test('is drawn once when the window changes', async () => {
        const window = new FakeWindow([PAGE], device);
        window.stage.show(find_source(PAGE), 0);
        const played = await window.draw(REST_FRAMES);
        window.stage.pause();
        await window.draw(REST_FRAMES);
        const paused = await window.draw(REST_FRAMES);
        window.resize(SMALLER);
        const changed = await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(played).toBeGreaterThan(REST_FRAMES / 2);
        expect(paused).toBe(0);
        expect(changed).toBe(1);
    });

    test('is drawn once when nothing may move', async () => {
        const window = new FakeWindow([PAGE], { ...device, still: true });
        window.stage.show(find_source(PAGE), 0);
        const drawn = await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(drawn).toBe(1);
        expect(window.tried).toBe(0);
    });
});

describe('the first picture while the other programs are built', () => {
    afterEach(close_browser);

    test.each<[string, Device, Pair]>([
        ['waits for them on a computer', COMPUTER, [1, 1]],
        ['moves at once on a phone', PHONE, [REST_FRAMES / 2, REST_FRAMES]],
    ])('%s', async (_, device, [least, most]) => {
        const window = new FakeWindow([PAGE, OTHER_PAGE], device);
        window.stage.show(find_source(PAGE), 0);
        window.gpu.stall();
        const waited = await window.draw(REST_FRAMES);
        window.gpu.build();
        const played = await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(waited).toBeWithin(least, most + 1);
        expect(played).toBeGreaterThan(REST_FRAMES / 2);
    });
});

describe('the end of a scene', () => {
    afterEach(close_browser);

    async function play_out(window: FakeWindow): Promise<void> {
        assert(window.ends === 0, 'the scene is over already');

        window.stage.seek(find_source(PAGE_SHORT), 0, LATE_SHARE);

        for (let frame = 0; frame < FRAMES_MOST; frame += 1) {
            if (window.ends > 0) break;

            await window.draw(1);
        }

        assert(window.ends === 1, 'the scene is never over');
    }

    test('is when a phone that stops for every program builds what is left', async () => {
        const window = new FakeWindow([PAGE_SHORT, OTHER_PAGE], { ...PHONE, busy: true });
        window.stage.show(find_source(PAGE_SHORT), 0);
        await window.draw(REST_FRAMES);
        const early = window.gpu.ordered;
        await play_out(window);
        expect(window.gpu.ordered).toBe(early);

        const rested = await window.draw(ENDING_FRAMES);
        expect(window.gpu.ordered).toBeGreaterThan(early);
        expect(rested).toBeLessThan(ENDING_FRAMES);

        const late = window.gpu.ordered;
        const moving = await window.draw(ENDING_FRAMES);
        expect(moving).toBe(ENDING_FRAMES);

        window.stage.show(find_source(OTHER_PAGE), 0);
        await window.draw(ENDING_FRAMES);
        window.stage.dispose();

        expect(window.gpu.ordered).toBe(late);
    });

    test('lets go of a visitor who goes on while the picture stands still', async () => {
        const window = new FakeWindow([PAGE_SHORT, OTHER_PAGE], { ...PHONE, busy: true });
        window.stage.show(find_source(PAGE_SHORT), 0);
        await window.draw(REST_FRAMES);
        await play_out(window);
        window.gpu.stall();
        await window.draw(ENDING_FRAMES);
        const stands = await window.draw(REST_FRAMES);
        window.stage.show(find_source(OTHER_PAGE), 0);
        window.gpu.build();
        await window.draw(ENDING_FRAMES);
        const moves = await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect([stands, moves]).toEqual([0, REST_FRAMES]);
    });

    test.each<[string, Device]>([
        ['a computer that stops for every program', { ...COMPUTER, busy: true }],
        ['a phone that builds beside the picture', PHONE],
    ])('goes on moving on %s', async (_, device) => {
        const window = new FakeWindow([PAGE_SHORT, OTHER_PAGE], device);
        window.stage.show(find_source(PAGE_SHORT), 0);
        await window.draw(REST_FRAMES);
        await play_out(window);
        const drawn = await window.draw(ENDING_FRAMES);
        window.stage.dispose();

        expect(drawn).toBe(ENDING_FRAMES);
    });
});

describe('the textures of a picture', () => {
    afterEach(close_browser);

    test.each<[string, Device, boolean]>([
        ['are kept for the last sizes on a phone', PHONE, true],
        ['are made anew for every size on a computer', COMPUTER, false],
    ])('%s', async (_, device, keeps) => {
        const window = new FakeWindow([PAGE], device);
        window.stage.show(find_source(PAGE), 0);
        await window.draw(REST_FRAMES);
        const counts: number[] = [];

        for (const size of [SMALLER, WHOLE, SMALLER, WHOLE]) {
            window.resize(size);
            await window.draw(2);
            counts.push(window.gpu.created);
        }

        const [first, , , last] = counts;
        const alive = window.gpu.created - window.gpu.dropped;

        for (let width = 400; width < 800; width += 20) {
            window.resize([width, 500]);
            await window.draw(1);
        }

        window.stage.dispose();

        expect(first === last).toBe(keeps);
        expect(window.gpu.created - window.gpu.dropped).toBeWithin(1, 4 * alive);
    });
});

describe('a stage that can not go on while programs are built', () => {
    afterEach(close_browser);

    test('starts over when the browser gives the graphics chip back', async () => {
        const window = new FakeWindow([PAGE, OTHER_PAGE], PHONE);
        window.stage.show(find_source(PAGE), 0);
        window.gpu.stall();
        await window.draw(REST_FRAMES);
        window.gpu.lose();
        await window.draw(1);

        expect([window.failures.length, window.reloads]).toEqual([0, 0]);

        window.canvas.dispatchEvent(new Event('webglcontextrestored'));

        expect([window.failures.length, window.reloads]).toEqual([0, 1]);
    });

    test('says so when the graphics chip is still there', async () => {
        const window = new FakeWindow([PAGE, OTHER_PAGE], PHONE);
        window.stage.show(find_source(PAGE), 0);
        window.gpu.stall();
        await window.draw(REST_FRAMES);
        window.gpu.broken = true;
        await window.draw(1);
        window.canvas.dispatchEvent(new Event('webglcontextrestored'));

        expect([window.failures.length, window.reloads]).toEqual([1, 0]);
    });
});

describe('the tiles of a picture', () => {
    afterEach(close_browser);

    test('are drawn for every kind of ray, on computers and phones together', async () => {
        const kinds: number[] = [];

        for (const device of [COMPUTER, PHONE]) {
            const window = new FakeWindow([PAGE], device);
            window.stage.show(find_source(PAGE), 0);
            await window.draw(REST_FRAMES);
            window.stage.dispose();
            kinds.push(...window.gpu.kinds);
        }

        expect(new Set(kinds)).toEqual(new Set(Object.values(TILE_KINDS)));
    });
});

describe('the first picture that anybody sees', () => {
    afterEach(close_browser);

    test.each([25, 60, 100])(
        'is as sharp as a phone can draw it in time, at %d ms for a megapixel',
        async (price) => {
            const window = new FakeWindow([PAGE], { ...PHONE, price });
            window.stage.show(find_source(PAGE), 0);
            const drawn = await window.draw(REST_FRAMES);
            window.stage.dispose();

            const { height, width } = window.canvas;

            expect(drawn).toBeGreaterThan(REST_FRAMES / 2);
            expect(window.tried).toBeGreaterThan(0);

            expect(price * width * height / MEGAPIXEL).toBeWithin(FRAME_MS / 2, FRAME_MS);
        },
    );

    test.each<[string, Device, boolean]>([
        ['a phone that is fast', { ...PHONE, price: 5 }, true],
        ['a phone with an unknown chip', { ...PHONE, mobile: false }, true],
        ['a phone with a pen', { ...COMPUTER, media: DEVICES.tablet_pen }, true],
        ['a phone that hovers', { ...COMPUTER, media: DEVICES.phone_hovering }, true],
        ['a computer without a mouse', { ...COMPUTER, media: DEVICES.computer_bare }, false],
        ['a laptop with the chip of a phone', { ...COMPUTER, mobile: true }, true],
        ['a phone while nobody looks', { ...PHONE, hidden: true, price: 100 }, true],
        ['a computer, which draws nothing only to try it', { ...COMPUTER, price: 100 }, false],
    ])('has every pixel on %s', async (_, device, tries) => {
        const window = new FakeWindow([PAGE], device);
        window.stage.show(find_source(PAGE), 0);
        await window.draw(REST_FRAMES);
        window.stage.dispose();

        const { height, width } = window.canvas;

        expect([width, height]).toEqual([LAYOUT.width, LAYOUT.height]);
        expect(window.tried > 0).toBe(tries);
    });
});

describe('a picture that is slow while the curtain rises', () => {
    afterEach(close_browser);

    test.each<[string, Device]>([
        ['a computer', { ...COMPUTER, price: SLOW_MS }],
        ['a phone', { ...PHONE, price: SLOW_MS }],
    ])('loses detail at once on %s', async (_, device) => {
        const window = new FakeWindow([PAGE], device);
        window.weight = SLOW_MS;
        window.hold_curtain();
        window.stage.show(find_source(PAGE), 0);
        await window.draw(REST_FRAMES);
        const { width } = window.canvas;
        window.release_curtain();
        await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(width).toBeLessThan(LAYOUT.width);
        expect(window.canvas.width).toBeLessThan(LAYOUT.width);
    });

    test.each<[string, Device]>([
        ['a computer', { ...COMPUTER, price: 1 }],
        ['a phone', { ...PHONE, price: 1 }],
    ])('keeps every pixel on %s that something else holds up', async (_, device) => {
        const window = new FakeWindow([PAGE], device);
        window.stage.show(find_source(PAGE), 0);
        await window.draw(REST_FRAMES);
        window.weight = SLOW_MS;
        await window.draw(4 * REST_FRAMES);
        window.stage.dispose();

        expect(window.timed).toBeGreaterThan(0);
        expect(window.timed).toBeLessThan(0.2 * REST_FRAMES);
        expect(window.canvas.width).toBe(LAYOUT.width);
    });

    test('has one size on a computer without a graphics chip and is never timed', async () => {
        const device = { ...COMPUTER, price: 10 * SLOW_MS, software: true };
        const window = new FakeWindow([PAGE], device);
        window.weight = 10 * SLOW_MS;
        window.stage.show(find_source(PAGE), 0);
        await window.draw(REST_FRAMES);
        const { width } = window.canvas;
        await window.draw(4 * REST_FRAMES);
        window.stage.dispose();

        expect(window.timed).toBe(0);
        expect(window.canvas.width).toBe(width);
        expect(width).toBe(Math.round(SOFTWARE_SHARE * LAYOUT.width));
    });

    test('is as soon in time in a window that grew', async () => {
        const window = new FakeWindow([PAGE], { ...COMPUTER, price: SLOW_MS });
        window.stage.show(find_source(PAGE), 0);
        window.resize(SMALL);
        await window.draw(REST_FRAMES);
        window.weight = 20 * SLOW_MS;
        await window.draw(REST_FRAMES);
        const { width } = window.canvas;
        window.weight = SLOW_MS;
        window.resize([LAYOUT.width, LAYOUT.height]);
        await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(width).toBe(SMALL[0]);
        expect(window.canvas.width).toBeLessThan(LAYOUT.width);
    });
});
