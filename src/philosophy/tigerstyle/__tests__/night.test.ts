import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { PAGES } from '../content';
import { Night } from '../engine/night';
import { load_scene } from '../scenes';
import { create_library } from './fakes';
import { skip } from './stage';
import type { Pair } from '@/philosophy/engine/vector';
import type { Load, Picture, Scene } from '../engine/scene';
import type { Stage } from '../engine/stage';

const BUDGET_MS = 13.2;
const BURST_MS = 8;
const BURST_FIRST_MAX = 66;
const BURST_FIRST_MIN = -8;
const FRAMES_MAX = 100_000;
const PREPARE_MS = 25;
const REFRESH_MS = 1000 / 60;
const SCENES = Object.freeze(PAGES.map(({ id }) => id));
const TALL = 810;
const UNIT = 800 * 450;
const VISIT_SECONDS_MAX = 100;
const WIDE = 1440;

const FULL: number = TALL * WIDE;
const OPENING = await load_scene('opening', create_library());

interface Speed {
    readonly base?: number;
    readonly burst?: Pair;
    readonly busy: number;
    readonly cap: number;
    readonly grain?: number;
    readonly heaviest: number;
    readonly hiccup?: number;
    readonly late?: number;
    readonly spared?: number;
    readonly trip?: number;
}

type Frame = (now: number) => void;

function weigh({ fixed, pixels }: Load, count: number): number {
    assert(fixed >= 0, 'work of a fixed size takes some time or none');
    assert(pixels > 0, 'a picture has pixels');
    assert(count > 0, 'the picture has no size');

    return fixed + pixels * count / UNIT;
}

class FakeComputer {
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
        assert(speed.busy >= 0, 'other work takes some time or none');
        assert(speed.cap >= REFRESH_MS, 'no browser is quicker than its screen');
        assert(speed.heaviest > 0, 'drawing takes time');

        this.speed = speed;
        spyOn(performance, 'now').mockImplementation(() => this.read_clock());
        spyOn(globalThis, 'devicePixelRatio').mockReturnValue(1 as never);

        spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(
            ((frame: Frame) => this.frames.push(frame)) as never,
        );
    }

    private look(): void {
        const size = this.canvas.width + 'x' + this.canvas.height;
        assert(size !== '0x0', 'the picture has no size');

        this.sizes.add(size);

        if (this.fade > 0) this.blanks += this.drawn === size ? 0 : 1;
    }

    private read_clock(): number {
        const { grain = 0 } = this.speed;
        assert(this.now > 0, 'the clock never started');
        assert(grain >= 0, 'a clock is coarse or it is exact');

        return grain === 0 ? this.now : Math.floor(this.now / grain) * grain;
    }

    private spend(whole: number): number {
        assert(whole >= 0, 'time ran backwards');
        assert(this.share <= 1, 'the picture is larger than the screen');

        return whole * this.share ** 2;
    }

    private time({ fixed, pixels }: Load): number {
        const { base = 0, heaviest, spared = 0 } = this.speed;
        assert(fixed >= 0, 'work of a fixed size takes some time or none');
        assert(pixels > 0, 'a picture has pixels');
        assert(spared < 1, 'a larger picture takes longer');

        const count = this.share ** 2 * FULL;
        const large = Math.max(0, count - UNIT);
        const load = heaviest / weigh(OPENING.peak, FULL);
        const spent = base + load * weigh({ fixed, pixels }, count - spared * large);
        assert(spent > 0, 'drawing takes time');

        return spent;
    }

    public get frame_ms(): number {
        const { start } = this.scene;
        assert(start.pixels > 0, 'a picture has pixels');

        return this.time(start);
    }

    public get heaviest_ms(): number {
        const { peak } = this.scene;
        assert(peak.pixels > 0, 'a picture has pixels');

        return this.time(peak);
    }

    public get share(): number {
        const { height, width } = this.canvas;
        assert(Math.min(height, width) > 0, 'the picture has no size');

        return Math.sqrt(width * height / FULL);
    }

    public clear(): void {
        assert(this.next !== null, 'there is no scene to open');
        assert(this.queued >= 0, 'time ran backwards');

        this.queued += PREPARE_MS;
        this.scene = this.next;
    }

    public draw(picture: Picture, fade: number): void {
        assert(picture.casts.length > 0, 'there is nobody to draw');
        assert(fade >= 0, 'the picture can not be darker than dark');

        this.drawn = this.canvas.width + 'x' + this.canvas.height;
        this.fade = fade;
        this.queued += this.frame_ms;
    }

    public finish(): void {
        const { burst = [0, 0], hiccup = 0, late = 0, trip = 0 } = this.speed;
        const [first, last] = burst;
        assert(Math.min(hiccup, late, trip) >= 0, 'time ran backwards');
        assert(first <= last, 'other work ends after it begins');

        const disturbed = this.trips >= first && this.trips < last;
        const drawn = this.queued > 0;
        this.now += trip + (disturbed ? BURST_MS : 0) + (this.trips % 3 === 1 ? 0 : late);
        this.now += drawn ? this.queued : hiccup;
        this.queued = 0;
        this.timings += drawn ? 1 : 0;
        this.trips += 1;
    }

    public async run(seconds: number): Promise<number> {
        assert(seconds > 0, 'a run takes time');

        const { busy, cap } = this.speed;
        const began = this.now;
        let count = 0;

        while (this.now < began + seconds * 1000) {
            assert(count < FRAMES_MAX, 'the run has no end');
            assert(this.frames.length > 0, 'the picture stopped moving');
            assert(this.frames.length <= this.waiting, 'the picture is drawn twice');

            const spent = this.frame_ms + this.spend(busy);
            const refreshes = Math.ceil(spent / REFRESH_MS - 1e-6);
            this.now += Math.max(cap, refreshes * REFRESH_MS);
            this.queued = Math.min(this.queued, this.frame_ms);
            count += 1;

            for (const frame of this.frames.splice(0)) frame(this.now);

            await Promise.resolve();
            this.look();
        }

        const spent = (this.now - began) / count;
        assert(spent > 0, 'a picture takes time');

        return spent;
    }

    public async start(id = 'opening'): Promise<void> {
        assert(id.length > 0, 'a scene has a name');

        this.next = id === 'opening' ? OPENING : await load_scene(id, create_library());

        const canvas = this.canvas as unknown as HTMLCanvasElement;
        const night = new Night(canvas, create_library(), this as unknown as Stage, false);
        this.night = night;
        await night.show({ id, step: 0 });
        void night.play();
        assert(this.frames.length === 1, 'the picture does not move');
    }

    public async visit(id: string): Promise<void> {
        assert(id.length > 0, 'a scene has a name');
        assert(this.night !== null, 'the visit has not begun');

        const { night } = this;
        let arrived = false;
        this.waiting = 2;
        this.next = await load_scene(id, create_library());
        await night.prepare(id);
        void night.show({ id, step: 0 }).then(() => { arrived = true; });

        for (let seconds = 0; seconds < VISIT_SECONDS_MAX; seconds += 1) {
            if (arrived) break;

            await this.run(0.1);
            await Bun.sleep(0);
        }

        assert(arrived, 'the scene never opened');
        this.waiting = 1;
    }
}

afterEach(() => { mock.restore(); });

describe('the picture', () => {
    test('stays sharp on a computer that keeps up', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 12.6 });
        await computer.start();
        await computer.run(20);

        expect(computer.share).toBe(1);
    });

    test.each([30, 40])('stays sharp at the %i frames a second of a power saver', async (rate) => {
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
    ])('is as large as a computer with %d ms of other work can draw', async (base, heaviest) => {
        const computer = new FakeComputer({ base, busy: 0, cap: REFRESH_MS, heaviest });
        await computer.start();

        expect(computer.share).toBeLessThan(1);
        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * 0.99, BUDGET_MS * 1.01);
    });

    test('is not made tiny for work that its size cannot change', async () => {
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
        ['the way to the graphics card and back', { trip: 3 }],
        ['timings that other work delays', { late: 5 }],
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
    ])('is not spoiled by other work for %d round trips at %d ms', async (trips, heaviest) => {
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
    ])('takes a short time to find its size at %d ms', async (heaviest, most) => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest });
        const began = performance.now();
        await computer.start();

        expect(performance.now() - began - PREPARE_MS).toBeLessThan(most);
    });

    test.each([
        ['is busy with something else', { busy: 24, cap: REFRESH_MS, heaviest: 1 }],
        ['turns out to be slower', { busy: 16, cap: REFRESH_MS, heaviest: 12.6 }],
    ])('gets smaller on a computer that %s, until it keeps up', async (_, speed) => {
        const computer = new FakeComputer(speed);
        await computer.start();
        const early = await computer.run(1);
        await computer.run(5);
        const late = await computer.run(20);

        expect(early).toBeGreaterThan(1.5 * REFRESH_MS);
        expect(late).toBeLessThan(1.05 * REFRESH_MS);
        expect(computer.share).toBeLessThan(0.9);
        expect(computer.share).toBeGreaterThan(0.6);
    });

    test.each(SCENES)('leaves room for the heaviest moment of %s', async (id) => {
        const speed = { base: 1, busy: 0, cap: REFRESH_MS, heaviest: 28 };
        const first = new FakeComputer(speed);
        await first.start(id);
        const later = new FakeComputer(speed);
        await later.start(id === 'opening' ? 'power-of-ten' : 'opening');
        await later.visit(id);

        expect(first.heaviest_ms).toBeWithin(BUDGET_MS * 0.99, BUDGET_MS * 1.01);
        expect(later.share).toBeCloseTo(first.share, 2);
    });

    test.each(SCENES)('is never lighter than at the start of %s', async (id) => {
        const { peak, start } = await load_scene(id, create_library());

        expect(Math.min(start.fixed, start.pixels)).toBeGreaterThan(0);

        for (const count of [FULL, UNIT, UNIT / 4]) {
            expect(weigh(peak, count)).toBeGreaterThan(weigh(start, count));
        }
    });

    test('changes its size for a new scene without being timed', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 30 });
        await computer.start('logical-interfaces');
        await computer.run(3);
        const { share } = computer;
        computer.timings = 0;
        await computer.visit('zero-technical-debt');

        expect(computer.share).toBeLessThan(share);
        expect(computer.timings).toBe(0);
    });

    test('grows when a computer gets quicker after a scene change', async () => {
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
    ])('gets its detail back once the work that slowed a new %s is done', async (_, seconds) => {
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
    ])('grows when a computer with %d ms of base work speeds up', async (base, least) => {
        const speed = { base, busy: 0, cap: REFRESH_MS, heaviest: 45 };
        const computer = new FakeComputer(speed);
        await computer.start();
        computer.speed = { ...speed, base: base / 2, heaviest: 22.5 };
        await computer.run(3);

        expect(computer.heaviest_ms).toBeWithin(BUDGET_MS * least, BUDGET_MS * 1.01);
    });

    test('keeps its size on a computer that is only a little quicker', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 45 });
        await computer.start();
        computer.speed = { ...computer.speed, heaviest: 36 };
        await computer.run(1);
        computer.sizes.clear();
        await computer.run(60);

        expect(computer.sizes.size).toBe(1);
    });

    test('keeps its size when the way to the graphics card is slow for a moment', async () => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest: 45 });
        await computer.start();
        computer.speed = { ...computer.speed, hiccup: 4 };
        await computer.run(1);
        computer.sizes.clear();
        await computer.run(60);

        expect(computer.sizes.size).toBe(1);
    });

    test.each([
        ['gets smaller', { busy: 24, cap: REFRESH_MS, heaviest: 1 }, 1],
        ['gets larger', { busy: 0, cap: REFRESH_MS, heaviest: 45 }, 9],
    ])('is never blank while it %s', async (_, speed, heaviest) => {
        const computer = new FakeComputer(speed);
        await computer.start();
        await computer.run(1);
        computer.sizes.clear();
        computer.speed = { ...speed, heaviest };
        await computer.run(9);

        expect(computer.sizes.size).toBeGreaterThan(1);
        expect(computer.blanks).toBe(0);
    });

    test.each([
        ['now and then on a computer that draws it small', { heaviest: 45 }, 1, 10],
        ['never on a computer that draws all of it', { heaviest: 9 }, 0, 0],
    ])('is timed %s', async (_, { heaviest }, least, most) => {
        const computer = new FakeComputer({ busy: 0, cap: REFRESH_MS, heaviest });
        await computer.start();
        computer.timings = 0;
        await computer.run(100);

        expect(computer.timings).toBeWithin(least, most + 1);
    });

    test('is not timed while a computer can not keep up', async () => {
        const computer = new FakeComputer({ busy: 40, cap: REFRESH_MS, heaviest: 25 });
        await computer.start();
        computer.timings = 0;
        await computer.run(2.5);

        expect(computer.share).toBeLessThan(0.7);
        expect(computer.timings).toBe(0);
    });
});
