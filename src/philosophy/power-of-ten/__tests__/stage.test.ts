import { afterAll, beforeAll, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { Stage } from '@/philosophy/engine/stage';
import { find_source } from '../scenes';
import { LAPTOP, layout_of } from './layouts';
import type { Layout } from '@/philosophy/engine/framing';
import type { Gpu, Layer, Program, ProgramLink, Target } from '@/philosophy/engine/gpu';
import type { Pair } from '@/philosophy/engine/vector';

const FRAME_MS = 1000 / 60;
const LAYOUT = layout_of(LAPTOP);
const OTHER_PAGE = 3;
const PAGE = 1;
const REST_FRAMES = 40;
const SMALLER: Pair = Object.freeze([800, 500] as const);

type Frame = (now: number) => void;

class FakeGpu {
    public readonly busy = false;
    public readonly gl = new Proxy({}, { get: read_name });
    public readonly light = 1;
    public pictures = 0;
    public readonly software = false;

    public readonly blend = run_now;
    public readonly cover = run_now;
    public readonly dispose = ignore;
    public readonly drop_target = ignore;
    public readonly use = ignore;
    public readonly write_depth = run_now;

    private built = Infinity;
    private linked = 0;

    public build(): void {
        this.built = Infinity;
    }

    public create_target(width: number, height: number, layers: readonly Layer[]): Target {
        assert(Math.min(width, height) > 0, 'a target has at least one pixel');
        assert(layers.length > 0, 'a target has at least one texture');

        return { buffer: {}, height, textures: layers.map(create_nothing), width };
    }

    public draw_into(target: Target | null): void {
        assert(target?.textures.length !== 0, 'the target is empty');

        this.pictures += target === null ? 1 : 0;
    }

    public finish(link: ProgramLink): Program {
        assert(this.is_linked(link), 'the program is not built yet');

        return { handle: link.handle, slots: [{ name: 'u_time', place: {}, type: 1 }] };
    }

    public is_linked({ handle }: ProgramLink): boolean {
        assert(handle !== null, 'there is no program to ask about');

        return Number(Reflect.get(handle, 'index')) < this.built;
    }

    public is_past(): boolean {
        return this.pictures > 0;
    }

    public link(): ProgramLink {
        this.linked += 1;

        return { done: {}, handle: { index: this.linked - 1 }, shaders: [] };
    }

    public mark(): WebGLSync {
        return {};
    }

    public stall(): void {
        this.built = this.linked;
    }
}

class FakeWindow {
    public readonly gpu = new FakeGpu();
    public readonly stage: Stage;

    private readonly canvas = Object.assign(new EventTarget(), {
        animate: create_curtain,
        'clientHeight': LAYOUT.height,
        'clientWidth': LAYOUT.width,
        height: 150,
        'isConnected': true,
        width: 300,
    });

    private readonly frames: Frame[] = [];
    private now = 0;
    private readonly seen: (() => void)[] = [];

    constructor(pages: readonly number[]) {
        assert(pages.length > 0, 'there is nothing to show');

        const { canvas, frames, gpu, seen } = this;

        class FakeResizeObserver {
            public readonly disconnect = ignore;
            public readonly observe = ignore;

            constructor(notice: () => void) {
                seen.push(notice);
            }
        }

        vi.stubGlobal('ResizeObserver', FakeResizeObserver);
        vi.stubGlobal('requestAnimationFrame', (frame: Frame) => frames.push(frame));

        this.stage = new Stage(gpu as unknown as Gpu, {
            canvas: canvas as unknown as HTMLCanvasElement,
            measure: read_layout,
            on_anchors: ignore,
            on_end: ignore,
            on_fail: complain,
            on_heard: ignore,
            on_played: ignore,
            on_wait: ignore,
            sources: pages.map(find_source),
        });
    }

    public async draw(frames: number): Promise<number> {
        assert(frames > 0, 'time does not stand still');

        const before = this.gpu.pictures;

        for (let count = 0; count < frames; count += 1) {
            assert(this.frames.length === 1, 'the stage waits for one frame at a time');

            this.now += FRAME_MS;

            for (const frame of this.frames.splice(0)) frame(this.now);

            await Bun.sleep(0);
        }

        const drawn = this.gpu.pictures - before;
        assert(drawn <= frames, 'a picture is drawn once in a frame');

        return drawn;
    }

    public resize([width, height]: Pair): void {
        assert(Math.min(width, height) > 0, 'the window has a size');
        assert(this.seen.length === 1, 'nobody watches the window');

        this.canvas.clientHeight = height;
        this.canvas.clientWidth = width;

        for (const notice of this.seen) notice();
    }
}

function answer(query: string): MediaQueryList {
    assert(query.includes('reduced-motion'), `nobody answers ${query}`);

    return Object.assign(new EventTarget(), { matches: false }) as MediaQueryList;
}

function complain(error: unknown): void {
    assert(error !== undefined, 'something went wrong without a reason');

    throw error;
}

function create_curtain(): object {
    return { cancel: ignore, 'playState': 'finished' };
}

function create_nothing(): object {
    return {};
}

function ignore(): void {
    return undefined;
}

function is_lost(): boolean {
    return false;
}

function read_layout(): Layout {
    return LAYOUT;
}

function read_name(chip: object, name: string | symbol): unknown {
    assert(Object.keys(chip).length === 0, 'the chip knows nothing on its own');
    assert(typeof name === 'string', 'WebGL is asked by name');

    if (name === 'isContextLost') return is_lost;
    return name === name.toUpperCase() ? 1 : create_nothing;
}

function run_now(draw: () => void): void {
    assert(typeof draw === 'function', 'there is nothing to draw');

    draw();
}

describe('a picture that stands still', () => {
    beforeAll(() => {
        vi.stubGlobal('addEventListener', ignore);
        vi.stubGlobal('devicePixelRatio', 1);
        vi.stubGlobal('document', { 'documentElement': new EventTarget() });
        vi.stubGlobal('getComputedStyle', () => ({ opacity: '1' }));
        vi.stubGlobal('matchMedia', answer);
    });

    afterAll(close_browser);

    test('is drawn once when the window changes', async () => {
        const window = new FakeWindow([PAGE]);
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

    test('is drawn once while the other programs are built', async () => {
        const window = new FakeWindow([PAGE, OTHER_PAGE]);
        window.stage.show(find_source(PAGE), 0);
        window.gpu.stall();
        const waited = await window.draw(REST_FRAMES);
        window.gpu.build();
        const played = await window.draw(REST_FRAMES);
        window.stage.dispose();

        expect(waited).toBe(1);
        expect(played).toBeGreaterThan(REST_FRAMES / 2);
    });
});
