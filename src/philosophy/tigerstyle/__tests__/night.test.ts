import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { CLOCK_RESERVE } from '@/philosophy/engine/gauge';
import { Pace } from '@/philosophy/engine/pace';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { Gpu } from '../engine/gpu';
import { Night } from '../engine/night';
import { load_scene } from '../scenes';
import { Library } from '../engine/library';
import { create_library, open_files } from './fakes';
import { FakeGraphics } from './graphics';
import { skip } from './stage';
import type { Pair } from '@/philosophy/engine/vector';
import type { Load, Picture, Scene } from '../engine/scene';
import type { Stage } from '../engine/stage';

const BUDGET_MS = 13.2;
const BURST_MS = 8;
const BURST_FIRST_MAX = 66;
const BURST_FIRST_MIN = -8;
const DARK_FRAMES_LEAST = 25;
const FILM_SECONDS = 2.5;
const FRAMES_MAX = 100_000;
const LIGHT_CURVE = 2.2;
const LIGHT_STEP_FIRST = 0.01;
const LIGHT_STEP_MOST = 0.05;
const LEVEL_STEP = 1.38;
const MICROTASKS = 10;
const PREPARE_MS = 25;
const REFRESH_MS = 1000 / 60;
const ROOM_MS_PHONE = 0.9 * REFRESH_MS / CLOCK_RESERVE;
const SLEEP_SHARE = 0.03;
const SLEEP_SPEED = 3;
const SCENES = Object.freeze(PAGES.map(({ id }) => id));
const TALL = 810;
const UNIT = 800 * 450;
const VISIT_SECONDS_MAX = 100;
const WAKE_MS = 250;
const WIDE = 1440;

const FULL: number = TALL * WIDE;

const LOADED: ReadonlyMap<string, Scene> = new Map(await Promise.all(
    SCENES.map(async (id) => [id, await load_scene(id, create_library())] as const),
));

const OPENING = find_scene('opening');

interface Drawn {
    readonly light: number;
    readonly moment: readonly number[];
    told: number;
}

interface Speed {
    readonly base?: number;
    readonly burst?: Pair;
    readonly busy: number;
    readonly cap: number;
    readonly grain?: number;
    readonly handheld?: boolean;
    readonly heaviest: number;
    readonly hiccup?: number;
    readonly late?: number;
    readonly overlaps?: boolean;
    readonly refresh?: number;
    readonly sleepy?: boolean;
    readonly spared?: number;
    readonly trip?: number;
}

type Frame = (now: number) => void;

function find_scene(id: string): Scene {
    assert(id.length > 0, 'the scene id is empty');

    const found = LOADED.get(id);
    assert(found !== undefined, `there is no scene called ${id}`);

    return found;
}

function read_moments(pictures: readonly Drawn[]): readonly (readonly number[])[] {
    assert(pictures.length > 0, 'the list of pictures is empty');
    assert(pictures.every(({ moment }) => moment.length > 2), 'a moment has fewer than 3 values');

    return pictures.map(({ moment }) => moment);
}

function weigh({ fixed, pixels }: Load, count: number): number {
    assert(fixed >= 0, 'the fixed time is negative');
    assert(pixels > 0, 'the time per pixel is not positive');
    assert(count > 0, 'the number of pixels is not positive');

    return fixed + pixels * count / UNIT;
}

class BrokenWorker extends EventTarget {
    public readonly terminate = skip;

    public break(): void {
        this.dispatchEvent(new Event('error'));
    }
}

class FakeComputer {
    private awake = 0;
    private debt = 0;
    private drawn = '';
    private fade = 0;
    private readonly frames: Frame[] = [];
    private next: Scene = OPENING;
    private night: Night | null = null;
    private now = 1000;
    private queued = 0;
    private scene: Scene = OPENING;
    private trips = 0;
    private waiting = 1;

    public blanks = 0;
    public clears = 0;
    public pictures: Drawn[] = [];
    public readonly sizes = new Set<string>();
    public speed: Speed;
    public timings = 0;

    public readonly advance = skip;

    public readonly canvas = {
        'clientHeight': TALL,
        'clientWidth': WIDE,
        height: 0,
        'isConnected': true,
        width: 0,
    };

    constructor(speed: Speed) {
        assert(speed.busy >= 0, 'the time of other work is negative');
        assert(speed.heaviest > 0, 'the heaviest draw time is not positive');

        const { cap, refresh = REFRESH_MS } = speed;
        assert(cap >= refresh, 'the frame interval is shorter than the refresh interval');

        this.speed = speed;
        spyOn(performance, 'now').mockImplementation(() => this.read_clock());
        spyOn(globalThis, 'devicePixelRatio').mockReturnValue(1 as never);

        spyOn(globalThis, 'matchMedia').mockReturnValue(
            (() => ({ matches: this.speed.handheld ?? false })) as never,
        );

        spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(
            ((frame: Frame) => this.frames.push(frame)) as never,
        );
    }

    private look(): void {
        const size = this.canvas.width + 'x' + this.canvas.height;
        assert(size !== '0x0', 'the picture size is zero');

        this.sizes.add(size);

        if (this.fade > 0) this.blanks += this.drawn === size ? 0 : 1;
    }

    private read_clock(): number {
        const { grain = 0 } = this.speed;
        assert(this.now > 0, 'the clock is not positive');
        assert(grain >= 0, 'the resolution of the clock is negative');

        return grain === 0 ? this.now : Math.floor(this.now / grain) * grain;
    }

    private spend(whole: number): number {
        assert(whole >= 0, 'the time at full size is negative');
        assert(this.share <= 1, 'the picture is larger than the screen');

        return whole * this.share ** 2;
    }

    private time({ fixed, pixels }: Load): number {
        const { base = 0, heaviest, spared = 0 } = this.speed;
        assert(fixed >= 0, 'the fixed time is negative');
        assert(pixels > 0, 'the time per pixel is not positive');
        assert(spared < 1, 'the spared share is not less than 1');

        const count = this.share ** 2 * FULL;
        const large = Math.max(0, count - UNIT);
        const load = heaviest / weigh(OPENING.peak, FULL);
        const spent = base + load * weigh({ fixed, pixels }, count - spared * large);
        assert(spent > 0, 'the draw time is not positive');

        return spent;
    }

    private work(): number {
        const slow = this.speed.sleepy ? SLEEP_SPEED + (1 - SLEEP_SPEED) * this.awake : 1;
        const spent = slow * this.frame_ms;
        assert(spent > 0, 'the draw time is not positive');

        this.awake = Math.min(1, this.awake + spent / WAKE_MS);

        return spent;
    }

    public get frame_ms(): number {
        const { start } = this.scene;
        assert(start.pixels > 0, 'the time per pixel at the start is not positive');

        return this.time(start);
    }

    public get heaviest_ms(): number {
        const { peak } = this.scene;
        assert(peak.pixels > 0, 'the time per pixel at the peak is not positive');

        return this.time(peak);
    }

    public get share(): number {
        const { height, width } = this.canvas;
        assert(Math.min(height, width) > 0, 'the picture size is not positive');

        return Math.sqrt(width * height / FULL);
    }

    public async ask(id: string, step: number): Promise<void> {
        assert(id.length > 0, 'the scene id is empty');
        assert(step >= 0, 'the step index is negative');
        assert(this.night !== null, 'the night is null');

        this.waiting += 1;
        await this.night.prepare(id);
        void this.night.show({ id, step });
        await Bun.sleep(0);
    }

    public clear(): void {
        assert(this.next !== null, 'the next scene is null');
        assert(this.queued >= 0, 'the queued time is negative');

        this.clears += 1;
        this.queued += PREPARE_MS;
        this.scene = this.next;
    }

    public draw(picture: Picture, fade: number): void {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(fade >= 0, 'the fade is negative');

        const { clock, shot, time } = picture;
        this.drawn = this.canvas.width + 'x' + this.canvas.height;
        this.fade = fade;
        this.queued += this.work() + this.spend(this.speed.busy);

        this.pictures.push({
            light: fade ** (1 / LIGHT_CURVE),
            moment: [time, clock, ...shot.eye, ...shot.goal],
            told: -1,
        });
    }

    public finish(): void {
        const { burst = [0, 0], hiccup = 0, late = 0, trip = 0 } = this.speed;
        const [first, last] = burst;
        assert(Math.min(hiccup, late, trip) >= 0, 'a delay is negative');
        assert(first <= last, 'the burst ends before it starts');

        const disturbed = this.trips >= first && this.trips < last;
        const drawn = this.queued > 0;
        this.awake = Math.max(0, this.awake - SLEEP_SHARE);
        this.now += trip + (disturbed ? BURST_MS : 0) + (this.trips % 3 === 1 ? 0 : late);
        this.now += drawn ? this.queued : hiccup;
        this.queued = 0;
        this.timings += drawn ? 1 : 0;
        this.trips += 1;
    }

    public async run(seconds: number): Promise<number> {
        assert(seconds > 0, 'the number of seconds is not positive');

        const { busy, cap, overlaps = false, refresh = REFRESH_MS } = this.speed;
        const began = this.now;
        let count = 0;

        while (this.now < began + seconds * 1000) {
            assert(count < FRAMES_MAX, 'the number of frames exceeds the limit');
            assert(this.frames.length > 0, 'no animation frame is requested');
            assert(this.frames.length <= this.waiting, 'too many animation frames are requested');

            const spent = this.debt + this.frame_ms + this.spend(busy);
            const refreshes = spent / refresh;
            const shown = overlaps ? Math.floor(refreshes) : Math.ceil(refreshes - 1e-6);
            const stall = Math.max(cap, shown * refresh);
            this.debt = overlaps ? Math.max(0, spent - stall) : 0;
            this.now += stall;
            this.queued = Math.min(this.queued, this.frame_ms);
            count += 1;

            for (const frame of this.frames.splice(0)) frame(this.now);

            for (let turn = 0; turn < MICROTASKS; turn += 1) await Promise.resolve();

            this.look();
        }

        const spent = (this.now - began) / count;
        assert(spent > 0, 'the mean frame time is not positive');

        return spent;
    }

    public async start(id = 'opening'): Promise<void> {
        assert(id.length > 0, 'the scene id is empty');

        this.next = find_scene(id);

        const canvas = this.canvas as unknown as HTMLCanvasElement;
        const night = new Night(canvas, create_library(), this as unknown as Stage, false);
        this.night = night;
        night.listen(({ step }) => { at(this.pictures, this.pictures.length - 1).told = step; });
        await night.show({ id, step: 0 });
        void night.play();
        assert(this.frames.length === 1, 'the number of requested animation frames is not 1');
    }

    public async stop(): Promise<void> {
        assert(this.night !== null, 'the night is null');
        assert(this.frames.length > 0, 'no animation frame is requested');

        this.night.dispose();
        this.now += REFRESH_MS;

        for (const frame of this.frames.splice(0)) frame(this.now);

        await Bun.sleep(0);
        assert(this.frames.length === 0, 'an animation frame is still requested');
    }

    public async visit(id: string, step = 0): Promise<void> {
        assert(id.length > 0, 'the scene id is empty');
        assert(step >= 0, 'the step index is negative');
        assert(this.night !== null, 'the night is null');

        const { night } = this;
        let arrived = false;
        this.waiting = 2;
        this.next = find_scene(id);
        await night.prepare(id);
        void night.show({ id, step }).then(() => { arrived = true; });

        for (let seconds = 0; seconds < VISIT_SECONDS_MAX; seconds += 1) {
            if (arrived) break;

            await this.run(0.1);
            await Bun.sleep(0);
        }

        assert(arrived, 'the scene did not open');
        this.waiting = 1;
    }

    public widen(share: number): void {
        assert(share > 0, 'the share is not positive');
        assert(share <= 1, 'the share is greater than 1');

        this.canvas.clientHeight = share * TALL;
        this.canvas.clientWidth = share * WIDE;
        this.night?.fit();
    }
}

async function count_cells(handheld: boolean): Promise<readonly number[]> {
    assert(typeof handheld === 'boolean', 'the handheld flag is not a boolean');

    const graphics = new FakeGraphics();
    const cells = new Set<number>();
    const worker = new BrokenWorker();

    const canvas = Object.assign(graphics.canvas, {
        'clientHeight': TALL,
        'clientWidth': WIDE,
        'isConnected': true,
    });

    function note(): void {
        const places = graphics.read().get('u_places');

        if (places === undefined) return;

        const { height, width } = graphics.read_size(places);
        cells.add(height * width);
    }

    open_files();
    Object.assign(worker, { 'postMessage': worker.break.bind(worker) });
    spyOn(Gpu, 'open').mockReturnValue(graphics.open());
    spyOn(globalThis, 'Worker').mockReturnValue(worker as unknown as Worker);
    spyOn(globalThis, 'devicePixelRatio').mockReturnValue(1 as never);
    spyOn(globalThis, 'matchMedia').mockReturnValue((() => ({ matches: handheld })) as never);

    spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(
        ((frame: Frame) => setTimeout(() => { frame(performance.now()); })) as never,
    );

    graphics.watch = note;

    const night = await Night.open(canvas as unknown as HTMLCanvasElement, true, 'opening');
    assert(night !== null, 'the night is null');
    await night.show({ id: 'opening', step: 0 });
    night.dispose();

    return [...cells];
}

async function film(
    id: string,
    step: number,
    run: (computer: FakeComputer) => Promise<unknown>,
): Promise<readonly Drawn[]> {
    assert(id.length > 0, 'the scene id is empty');
    assert(step >= 0, 'the step index is negative');
    assert(typeof run === 'function', 'the run callback is not a function');

    const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 9 });
    await computer.start(id);
    await computer.ask(id, step);
    await computer.run(FILM_SECONDS);
    computer.pictures = [];
    await run(computer);
    assert(computer.pictures.length > 1, 'fewer than 2 pictures were drawn');

    return computer.pictures;
}

afterEach(() => { mock.restore(); });

describe('a change of scene', () => {
    const leaves = PAGES.flatMap(({ id, steps }, page) => {
        const after = PAGES[page + 1];
        const before = PAGES[page - 1];

        return [
            ...(after ? [[id, steps.length - 1, after.id, 0] as const] : []),
            ...(before ? [[id, 0, before.id, before.steps.length - 1] as const] : []),
        ];
    });

    test.each(leaves)('%s continues with step %i until it is dark', async (...leave) => {
        const [id, step, next, step_next] = leave;
        const stays = await film(id, step, (computer) => computer.run(1));
        const goes = await film(id, step, (computer) => computer.visit(next, step_next));
        const dark = goes.findIndex(({ light }) => light === 0);

        expect(dark).toBeGreaterThan(DARK_FRAMES_LEAST);
        expect(read_moments(goes).slice(0, dark)).toEqual(read_moments(stays).slice(0, dark));
        expect(new Set(goes.slice(0, dark).map(({ told }) => told))).toEqual(new Set([step]));
    });

    test('the light changes by less than 0.05 per frame', async () => {
        const pictures = await film('assertions', 0, async (computer) => {
            await computer.visit('logical-interfaces');
            await computer.run(1);
        });

        const lights = pictures.map(({ light }) => light);

        const jumps = lights.slice(1)
            .map((light, index) => Math.abs(light - at(lights, index)))
            .filter((jump) => jump > 0);

        expect(at(lights, 0)).toBeGreaterThan(1 - LIGHT_STEP_FIRST);
        expect(Math.min(...lights)).toBe(0);
        expect(at(lights, lights.length - 1)).toBe(1);
        expect(Math.max(...jumps)).toBeLessThan(LIGHT_STEP_MOST);
        expect(at(jumps, 0)).toBeLessThan(LIGHT_STEP_FIRST);
        expect(at(jumps, jumps.length - 1)).toBeLessThan(LIGHT_STEP_FIRST);
    });

    test('a scene that is requested again before it is dark continues', async () => {
        const stays = await film('dimensionality', 0, (computer) => computer.run(2));
        let clears = 0;

        const returns = await film('dimensionality', 0, async (computer) => {
            clears = -computer.clears;
            await computer.ask('zero-dependencies', 0);
            await computer.run(0.3);
            await computer.ask('dimensionality', 1);
            await computer.run(2);
            clears += computer.clears;
        });

        const [came, stayed] = [returns, stays].map((pictures) => (
            read_moments(pictures).map((moment) => at(moment, 0))
        ));

        expect(Math.min(...returns.map(({ light }) => light))).toBeWithin(0.1, 0.9);
        expect(at(returns, returns.length - 1)).toMatchObject({ light: 1, told: 1 });
        expect(came?.slice(0, stays.length)).toEqual(stayed);
        expect(clears).toBe(0);
    });

    test('opens the new scene once after several fast requests', async () => {
        let clears = 0;

        const pictures = await film('dimensionality', 0, async (computer) => {
            clears = -computer.clears;
            await computer.ask('zero-dependencies', 0);
            await computer.run(0.1);
            await computer.ask('dimensionality', 0);
            await computer.ask('zero-dependencies', 1);
            await computer.run(2);
            clears += computer.clears;
        });

        expect(clears).toBe(1);
        expect(at(pictures, pictures.length - 1)).toMatchObject({ light: 1, told: 1 });
    });

    test('does not open the new scene after dispose', async () => {
        let clears = 0;

        await film('dimensionality', 0, async (computer) => {
            clears = -computer.clears;
            await computer.ask('zero-dependencies', 0);
            await computer.run(0.1);
            await computer.stop();
            clears += computer.clears;
        });

        expect(clears).toBe(0);
    });
});

describe('the smoke', () => {
    test('has a quarter of its cells on a handheld device', async () => {
        const computer = await count_cells(false);
        const phone = await count_cells(true);

        expect(computer).toEqual([128 * 400]);
        expect(phone).toEqual([64 * 200]);
    });
});

describe('the picture', () => {
    test('has the full size on a computer that is fast enough', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 12.6 });
        await computer.start();
        await computer.run(20);

        expect(computer.share).toBe(1);
    });

    test.each([30, 40])('has the full size at a limit of %i frames per second', async (rate) => {
        const computer = new FakeComputer({ busy: 0, cap: 1000 / rate, heaviest: 12.6 });
        await computer.start();
        await computer.run(20);

        expect(computer.share).toBe(1);
    });

    test.each([
        [0, 14],
        [1, 40],
        [3, 25],
        [5, 16],
    ])('fits the frame budget with %d ms of fixed work', async (base, heaviest) => {
        const computer = new FakeComputer({ base, busy: 0, cap: REFRESH_MS, heaviest });
        await computer.start();

        expect(computer.share).toBeLessThan(1);
        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * 0.99, BUDGET_MS * 1.01);
    });

    test.each([20, 28, 40])('fits a phone with a low idle clock, at %d ms', async (heaviest) => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest, sleepy: true };
        const computer = new FakeComputer(speed);
        const began = performance.now();
        await computer.start();

        const least = ROOM_MS_PHONE / LEVEL_STEP;
        expect(computer.heaviest_ms).toBeWithin(least * 0.95, ROOM_MS_PHONE * 1.05);
        expect(performance.now() - began).toBeLessThan(1500);
    });

    test('becomes larger on a phone that is faster than measured', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest: 40 };
        const computer = new FakeComputer(speed);
        await computer.start();
        const { share } = computer;
        computer.speed = { ...speed, heaviest: 20 };
        await computer.run(20);
        const spent = await computer.run(10);

        expect(computer.share).toBeGreaterThan(share * 1.3);
        expect(spent).toBeLessThan(REFRESH_MS * 1.03);
    });

    test('becomes smaller on a phone that is slower than measured', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest: 20 };
        const computer = new FakeComputer(speed);
        await computer.start();
        const { share } = computer;
        computer.speed = { ...speed, heaviest: 44 };
        await computer.run(20);
        const spent = await computer.run(10);

        expect(computer.share).toBeLessThan(share);
        expect(spent).toBeLessThan(REFRESH_MS * 1.03);
    });

    test.each([140, 170, 200])('is small enough for a slow phone, at %d ms', async (heaviest) => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest };
        const computer = new FakeComputer(speed);
        await computer.start();
        await computer.run(20);
        const spent = await computer.run(10);

        expect(computer.share).toBeLessThan(0.36);
        expect(spent).toBeLessThan(REFRESH_MS * 1.03);
    });

    test.each([
        [false, 0.36],
        [true, 0.21],
    ])('has a minimum size (handheld: %p)', async (handheld, least) => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld, heaviest: 3000 };
        const computer = new FakeComputer(speed);
        await computer.start();
        await computer.run(20);

        expect(computer.share).toBeCloseTo(least, 2);
    });

    test('does not change its size on a phone while a scene loads', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest: 28 };
        const computer = new FakeComputer(speed);
        await computer.start();
        const { share } = computer;
        const work = spyOn(Library.prototype, 'take_work').mockReturnValue(true);
        computer.speed = { ...speed, heaviest: 80 };
        await computer.run(1);
        const loading = computer.share;
        work.mockReturnValue(false);
        await computer.run(1);

        expect(loading).toBe(share);
        expect(computer.share).toBeLessThan(share);
    });

    test.each([20, 28])('does not shrink to reach 90 Hz, at %d ms', async (heaviest) => {
        const refresh = 1000 / 90;
        const speed = { busy: 0, cap: refresh, handheld: true, heaviest, overlaps: true, refresh };
        const computer = new FakeComputer(speed);
        await computer.start();
        await computer.run(30);
        const spent = await computer.run(20);

        expect(spent).toBeGreaterThan(refresh * 1.15);
        expect(spent).toBeLessThan(REFRESH_MS);
    });

    test('is not measured while it plays on a phone', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, handheld: true, heaviest: 40 };
        const computer = new FakeComputer(speed);
        await computer.start();
        const { timings } = computer;
        await computer.run(40);

        expect(computer.timings).toBe(timings);
    });

    test('is reduced only a little for work that does not depend on its size', async () => {
        const computer = new FakeComputer({ base: 12, busy: 0, cap: REFRESH_MS, heaviest: 9 });
        await computer.start();

        expect(computer.share).toBeGreaterThan(0.7);
    });

    test.each([18, 26, 40])('fits when large pictures cost less, at %d ms', async (heaviest) => {
        const speed = { base: 0.5, busy: 0, cap: REFRESH_MS, heaviest, spared: 0.3 };
        const computer = new FakeComputer(speed);
        await computer.start();

        expect(computer.share).toBeLessThan(1);
        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * 0.96, BUDGET_MS * 1.04);
    });

    test.each([
        ['the round trip time to the graphics card', { trip: 3 }],
        ['delayed timings', { late: 5 }],
    ])('does not depend on %s', async (_, trouble) => {
        const speed = { busy: 0, cap: REFRESH_MS, heaviest: 30 };
        const calm = new FakeComputer(speed);
        await calm.start();
        const troubled = new FakeComputer({ ...speed, ...trouble });
        await troubled.start();

        expect(troubled.share).toBeCloseTo(calm.share, 3);
    });

    test.each([
        [10, 20],
        [24, 30],
        [60, 30],
    ])('fits despite other work for %d round trips at %d ms', async (trips, heaviest) => {
        const speed = { busy: 0, cap: REFRESH_MS, heaviest };

        for (let first = BURST_FIRST_MIN; first < BURST_FIRST_MAX; first += 1) {
            const computer = new FakeComputer({ ...speed, burst: [first, first + trips] });
            await computer.start();

            expect(computer.heaviest_ms).toBeLessThan(BUDGET_MS * 1.01);

            if (computer.heaviest_ms > BUDGET_MS * 0.99) continue;

            computer.speed = speed;
            await computer.run(2.5);

            expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * 0.99, BUDGET_MS * 1.01);
        }
    });

    test.each([
        [12.6, 30],
        [30, 300],
        [100, 500],
        [400, 1000],
    ])('the size is found in a short time at %d ms', async (heaviest, most) => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest });
        const began = performance.now();
        await computer.start();

        expect(performance.now() - began - PREPARE_MS).toBeLessThan(most);
    });

    test.each([
        ['runs other work', { busy: 24, cap: REFRESH_MS, heaviest: 1 }],
        ['is slower than measured', { busy: 16, cap: REFRESH_MS, heaviest: 12.6 }],
    ])('becomes smaller on a computer that %s', async (_, speed) => {
        const computer = new FakeComputer({ ...speed, busy: 0 });
        await computer.start();
        computer.speed = speed;
        const early = await computer.run(0.3);
        await computer.run(5);
        const late = await computer.run(20);

        expect(early).toBeGreaterThan(1.5 * REFRESH_MS);
        expect(late).toBeLessThan(1.05 * REFRESH_MS);
        expect(computer.share).toBeLessThan(0.9);
        expect(computer.share).toBeGreaterThan(0.6);
    });

    test.each(SCENES)('fits the budget at the heaviest moment of %s', async (id) => {
        const speed = { base: 1, busy: 0, cap: REFRESH_MS, heaviest: 28 };
        const first = new FakeComputer(speed);
        await first.start(id);
        const later = new FakeComputer(speed);
        await later.start(id === 'opening' ? 'power-of-ten' : 'opening');
        await later.visit(id);

        expect(first.heaviest_ms).toBeWithin(BUDGET_MS * 0.99, BUDGET_MS * 1.01);
        expect(later.share).toBeCloseTo(first.share, 2);
    });

    test.each(SCENES)('costs more at the peak than at the start of %s', async (id) => {
        const { peak, start } = await load_scene(id, create_library());

        expect(Math.min(start.fixed, start.pixels)).toBeGreaterThan(0);

        for (const count of [FULL, UNIT, UNIT / 4]) {
            expect(weigh(peak, count)).toBeGreaterThan(weigh(start, count));
        }
    });

    test('changes its size for a new scene without a measurement', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 30 });
        await computer.start('logical-interfaces');
        await computer.run(3);
        const { share } = computer;
        computer.timings = 0;
        await computer.visit('zero-technical-debt');

        expect(computer.share).toBeLessThan(share);
        expect(computer.timings).toBe(0);
    });

    test('becomes larger when the computer is faster after a scene change', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 40 });
        await computer.start();
        computer.speed = { ...computer.speed, heaviest: 20 };
        await computer.visit('dimensionality');

        expect(computer.heaviest_ms).toBeLessThan(BUDGET_MS * 0.7);

        await computer.run(3);

        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * 0.98, BUDGET_MS * 1.01);
    });

    test.each([
        ['page', 0],
        ['scene', 100],
    ])('returns to the full size after the slow start of a new %s', async (_, seconds) => {
        const computer = new FakeComputer({
            busy: 0,
            cap: REFRESH_MS,
            grain: 1,
            heaviest: 50,
        });

        await computer.start();

        if (seconds > 0) {
            await computer.run(seconds);
            await computer.visit('zero-dependencies');
        }

        expect(computer.share).toBeLessThan(0.55);

        computer.speed = { ...computer.speed, heaviest: 0.5 };
        await computer.run(3);

        expect(computer.share).toBe(1);
    });

    test.each([
        [0, 0.98],
        [4, 0.7],
    ])('grows when a computer with %d ms of fixed work speeds up', async (base, least) => {
        const speed = { base, busy: 0, cap: REFRESH_MS, heaviest: 45 };
        const computer = new FakeComputer(speed);
        await computer.start();
        computer.speed = { ...speed, base: base / 2, heaviest: 22.5 };
        await computer.run(3);

        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * least, BUDGET_MS * 1.01);
    });

    test('does not change its size when the computer is slightly faster', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 45 });
        await computer.start();
        computer.speed = { ...computer.speed, heaviest: 36 };
        await computer.run(1);
        computer.sizes.clear();
        await computer.run(60);

        expect(computer.sizes.size).toBe(1);
    });

    test('does not change its size when the round trip to the GPU is slow', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 45 });
        await computer.start();
        computer.speed = { ...computer.speed, hiccup: 4 };
        await computer.run(1);
        computer.sizes.clear();
        await computer.run(60);

        expect(computer.sizes.size).toBe(1);
    });

    test.each([
        ['gets smaller', { busy: 0, heaviest: 1 }, { busy: 24, heaviest: 1 }],
        ['gets larger', { busy: 0, heaviest: 45 }, { busy: 0, heaviest: 9 }],
    ])('is not blank while it %s', async (_, before, after) => {
        const computer = new FakeComputer({ ...before, cap: REFRESH_MS });
        await computer.start();
        await computer.run(1);
        computer.sizes.clear();
        computer.speed = { ...after, cap: REFRESH_MS };
        await computer.run(9);

        expect(computer.sizes.size).toBeGreaterThan(1);
        expect(computer.blanks).toBe(0);
    });

    test.each([
        ['at intervals on a computer that draws a reduced size', { heaviest: 45 }, 1, 10],
        ['never on a computer that draws the full size', { heaviest: 9 }, 0, 0],
    ])('is measured %s', async (_, { heaviest }, least, most) => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest });
        await computer.start();
        computer.timings = 0;
        await computer.run(100);

        expect(computer.timings).toBeWithin(least, most + 1);
    });

    test('is measured fewer than 25 times in 20 seconds on a slow computer', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, heaviest: 25 };
        const computer = new FakeComputer(speed);
        await computer.start();
        computer.speed = { ...speed, busy: 40 };
        computer.timings = 0;
        await computer.run(20);

        expect(computer.share).toBeLessThan(0.7);
        expect(computer.timings).toBeGreaterThan(0);
        expect(computer.timings).toBeLessThan(25);
    });

    test.each([
        ['a smaller window', 1, 1, 0.5],
        ['a larger window', 1, 0.5, 1],
        ['a screen with more pixels', 1.25, 0.5, 0.5],
    ])('has the full resolution of %s', async (_, density, before, after) => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 5 });
        computer.widen(before);
        await computer.start();
        await computer.run(0.5);
        const resize = spyOn(Pace.prototype, 'resize');
        spyOn(globalThis, 'devicePixelRatio').mockReturnValue(density as never);

        if (before !== after) computer.widen(after);

        await computer.run(0.5);
        const [wide, tall] = [density * after * WIDE, density * after * TALL].map(Math.round);
        const { height, width } = computer.canvas;

        expect([width, height]).toEqual([Number(wide), Number(tall)]);
        expect(resize.mock.lastCall).toEqual([(density * after) ** 2 * FULL]);
    });

    test('has the full size when frames are late for another reason', async () => {
        const speed = { busy: 0, cap: REFRESH_MS, heaviest: 5 };
        const computer = new FakeComputer(speed);
        await computer.start();
        computer.speed = { ...speed, cap: 2.5 * REFRESH_MS };
        await computer.run(20);

        expect(computer.sizes.size).toBe(1);
        expect(computer.share).toBe(1);
    });
});
