import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { wait_for_frame, wait_for_turn } from '@/philosophy/engine/frame';
import { find_lasting_price, time_drawing } from '@/philosophy/engine/gauge';
import { FrameLimiter } from '@/philosophy/engine/limiter';
import { Pace } from '@/philosophy/engine/pace';
import { is_handheld } from '@/philosophy/engine/renderer';
import { at, type Pair } from '@/philosophy/engine/vector';
import { Atlas, type Supply } from './atlas';
import { Gpu, type Size } from './gpu';
import type { Loader } from './loader';
import type { AreaName, Moment } from './moment';
import { link_programs } from './programs';
import { Queue } from './queue';
import { rehearse } from './rehearsal';
import { Scenery } from './scenery';
import { Stage, type Seen } from './stage';
import type { Need } from './strips';
import { Trial } from './trial';

export const GROUND_HIGH = 0.3;
export const LEAN_MOST: Pair = Object.freeze([46, 18] as const);

const DETAIL_SOFTWARE = 0.45;
const FRAMES_MAX = 2 ** 40;
const GAP = 0.02;
const GROUND_LOW = -0.42;
const GROUND_MORE = 0.15;
const LEAN_RATE = 3.5;
const OPEN_SECONDS = 0.7;
const PIXELS_MAX = 2560 * 1440;
const SHUT_SECONDS = 0.35;
const SPENT_MAX = 0.05;
const STAY_SECONDS = 0.45;

export interface Cover {
    readonly left: number;
    readonly low: number;
}

export interface Now {
    readonly aspect: number;
    readonly before: number;
    readonly clock: number;
    readonly left: number;
    readonly step: number;
    readonly time: number;
}

export interface Order {
    readonly cover: () => Cover;
    readonly need: Need;
    readonly scene: Promise<Scene>;
    readonly step: number;
}

export interface Scene {
    readonly area: AreaName;
    readonly lasts: readonly number[];
    readonly read: (now: Now) => Moment;
    readonly stills: readonly number[];
}

interface Place extends Omit<Order, 'need' | 'scene'> {
    readonly before: number;
    readonly scene: Scene;
}

interface Opening {
    readonly loader: Loader;
    readonly need: Need;
    readonly still: boolean;
}

interface Workshop {
    readonly atlas: Atlas;
    readonly queue: Queue;
    readonly scenery: Scenery;
    readonly stage: Stage;
    readonly still: boolean;
}

export class Watch {
    public readonly still: boolean;
    private readonly atlas: Atlas;
    private readonly canvas: HTMLCanvasElement;
    private clock = 0;
    private covered: Cover = { left: 0, low: 0 };
    private readonly handheld = is_handheld();
    private last = 0;
    private lean: Pair = [0, 0];
    private lean_goal: Pair = [0, 0];
    private readonly limiter = new FrameLimiter(this.handheld);
    private next: Place | null = null;
    private order: Order | null = null;
    private readonly pace: Pace;
    private place: Place | null = null;
    private playing = false;
    private readonly queue: Queue;
    private readonly scenery: Scenery;
    private readonly software: boolean;
    private shut = 1;
    private size: Size = { height: 1, width: 1 };
    private readonly stage: Stage;
    private stay = 0;
    private time = 0;

    constructor(canvas: HTMLCanvasElement, { atlas, queue, scenery, stage, still }: Workshop) {
        assert(canvas.isConnected, 'the canvas is not on the page');
        assert(atlas.colors !== atlas.reliefs, 'the relief is a picture of its own');
        assert(queue.rushes, 'the pictures are already moving');
        assert(scenery.leaves.size[0] > 0, 'the leaves have no size');
        assert(!stage.gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(typeof still === 'boolean', 'the pictures move or they do not');

        this.atlas = atlas;
        this.canvas = canvas;
        const { software } = stage.gpu;
        const top = software ? DETAIL_SOFTWARE : 1;
        this.pace = new Pace(top, this.handheld, () => this.time_picture());
        this.queue = queue;
        this.scenery = scenery;
        this.software = software;
        this.stage = stage;
        this.still = still;
        this.measure();
    }

    public static async open(
        canvas: HTMLCanvasElement,
        opening: Opening,
    ): Promise<Watch | null> {
        assert(canvas.isConnected, 'the canvas is not on the page');
        assert(opening.need.strips.length > 0, 'the first scene shows nobody');

        const { loader, need, still } = opening;

        const gpu = Gpu.open(canvas, still);

        if (!gpu) return null;

        const queue = new Queue({ read_clock, wait_for_frame, wait_for_turn });
        const supply: Supply = { loader, queue };
        const atlas = new Atlas(gpu, supply);
        void Promise.allSettled([atlas.load(need.strips)]);

        const { scenery, stage } = await build(gpu, supply, atlas, opening);

        return new Watch(canvas, { atlas, queue, scenery, stage, still });
    }

    public dispose(): void {
        this.playing = false;
        this.stage.gpu.dispose();
    }

    public fit(): void {
        this.measure();

        if (this.place !== null) this.covered = this.place.cover();

        if (this.still) this.draw();
    }

    public hold(clock: number): void {
        assert(clock >= 0, 'the scene has not begun');

        this.clock = clock;
        this.time = clock;
        this.shut = 0;
        this.draw();
        this.stage.finish();
    }

    public async play(): Promise<void> {
        assert(!this.playing, 'the watch is already playing');

        if (this.still) return;

        this.playing = true;
        this.queue.rushes = false;
        this.last = await this.limiter.wait();

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            const now = await this.limiter.wait();

            if (!this.playing) break;

            this.tick(now);
        }
    }

    public point([across, along]: Pair): void {
        assert(Math.abs(across) <= 1, 'the pointer is off the page');
        assert(Math.abs(along) <= 1, 'the pointer is off the page');

        this.lean_goal = [across * LEAN_MOST[0], along * LEAN_MOST[1]];
    }

    public async prepare({ area, strips }: Need): Promise<void> {
        assert(area.length > 0, 'the scene is nowhere');
        assert(strips.length > 0, 'a scene has somebody in it');

        await Promise.all([this.atlas.load(strips), this.scenery.load(area)]);
    }

    public async show(order: Order): Promise<void> {
        assert(order.step >= 0, 'the steps are counted from zero');

        this.next = null;
        this.order = order;
        this.pace.rest();
        const [scene] = await Promise.all([order.scene, this.prepare(order.need)]);

        if (this.order !== order) return;

        const before = this.place?.scene === scene ? this.place.step : order.step;
        const place = { before, cover: order.cover, scene, step: order.step };

        if (this.still) {
            this.enter(place);
            this.hold(at(scene.stills, order.step));
        } else if (this.place === null) {
            this.enter(place);

            if (this.playing) return;
            if (this.handheld) await this.rate(place);
        } else {
            this.next = place;
        }
    }

    private choose_size(detail: number): Size {
        assert(detail > 0, 'the picture has no detail');
        assert(detail <= 1, 'the picture has more detail than the screen');

        const { height, width } = this.size;
        const density = Math.min(devicePixelRatio, 2, Math.sqrt(PIXELS_MAX / (width * height)));
        const scale = density * detail;

        return {
            height: Math.max(1, Math.round(height * scale)),
            width: Math.max(1, Math.round(width * scale)),
        };
    }

    private draw(): void {
        const { place, stage } = this;

        if (place === null) return;
        if (stage.gpu.gl.isContextLost()) return;

        this.resize();
        stage.draw(this.read(place), this.look());
    }

    private enter(place: Place): void {
        assert(place.step < place.scene.stills.length, 'the scene has fewer steps');

        const moved = this.place?.scene !== place.scene;

        if (this.place !== null) {
            if (!moved) this.keep(this.place);
        }

        this.clock = 0;
        this.covered = place.cover();
        this.next = null;
        this.place = place;

        if (!moved) return;

        this.time = 0;
        this.pace.forget();
    }

    private keep(place: Place): void {
        assert(place.step >= 0, 'the steps are counted from zero');

        if (this.still) return;
        if (this.stage.gpu.gl.isContextLost()) return;

        this.stage.keep(this.read(place), { ...this.look(), stay: 0 });
        this.stay = 1;
    }

    private keep_pace(stall: number): void {
        assert(stall >= 0, 'time ran backwards');

        if (this.software) return;

        const { height, width } = this.choose_size(1);
        this.pace.resize(height * width);

        if (this.queue.take_work()) this.pace.skip();
        else this.pace.note(stall);
    }

    private look(): Seen {
        const { covered, lean, shut, stay } = this;
        assert(stay >= 0, 'the picture before this one is gone');

        return { center: find_center(covered), lean, shut, stay };
    }

    private measure(): void {
        const { canvas } = this;
        const [height, width] = [canvas.clientHeight, canvas.clientWidth];
        assert(height >= 0, 'the picture has no height');
        assert(width >= 0, 'the picture has no width');

        this.size = { height: Math.max(1, height), width: Math.max(1, width) };
    }

    private async rate(place: Place): Promise<void> {
        assert(place.step >= 0, 'the steps are counted from zero');
        assert(!this.still, 'a picture that stands still is never late');
        assert(!this.playing, 'the pictures are already moving');

        assert(this.handheld, 'a computer is timed only when it is late');

        const { pace, stage } = this;

        const trial = new Trial(stage, {
            moment: this.read(place),
            seen: { ...this.look(), shut: 0, stay: 0 },
            size: this.choose_size(pace.detail),
        });

        const price = await find_lasting_price(trial);

        if (stage.gpu.gl.isContextLost()) return;

        trial.drop();

        if (!document.hidden) pace.expect(price);
    }

    private read({ before, scene, step }: Place): Moment {
        assert(before >= 0, 'the steps are counted from zero');
        assert(scene.stills.length > step, 'the scene has fewer steps');

        const { atlas, canvas, clock, covered, time } = this;
        const aspect = canvas.width / canvas.height;
        const moment = scene.read({ aspect, before, clock, left: covered.left, step, time });
        atlas.complete(moment.sprites, warn);

        return moment;
    }

    private resize(): void {
        const { canvas, pace } = this;
        const { height, width } = this.choose_size(pace.detail);

        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
    }

    private tick(now: number): void {
        assert(Number.isFinite(now), 'the time is not a number');

        const { next } = this;
        const stall = Math.max(0, now - this.last);
        const spent = Math.min(stall / 1000, SPENT_MAX);
        const share = 1 - Math.exp(-LEAN_RATE * spent);
        const fades = next !== null && next.scene !== this.place?.scene;
        const change = fades ? spent / SHUT_SECONDS : -spent / OPEN_SECONDS;
        const was_dark = this.shut >= 1;
        this.clock += spent;
        this.last = now;
        this.stay = Math.max(0, this.stay - spent / STAY_SECONDS);
        this.time += spent;

        this.lean = [
            this.lean[0] + (this.lean_goal[0] - this.lean[0]) * share,
            this.lean[1] + (this.lean_goal[1] - this.lean[1]) * share,
        ];

        this.keep_pace(stall);

        if (this.place !== null) this.shut = clamp(this.shut + change, 0, 1);

        if (this.place !== null) {
            if (this.clock >= at(this.place.scene.lasts, this.place.step)) this.enter(this.place);
        }

        if (next !== null) {
            const ready = fades ? was_dark : true;

            if (ready) this.enter(next);
        }

        this.draw();
    }

    private time_picture(): number {
        if (this.place === null) return 0;

        return time_drawing(() => this.draw(), () => this.stage.finish());
    }
}

async function build(
    gpu: Gpu,
    supply: Supply,
    atlas: Atlas,
    { need: { area }, still }: Opening,
): Promise<Pick<Workshop, 'scenery' | 'stage'>> {
    assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
    assert(supply.queue.rushes, 'the pictures are already moving');
    assert(atlas.colors !== atlas.reliefs, 'the relief is a picture of its own');
    assert(area.length > 0, 'the scene is nowhere');
    assert(typeof still === 'boolean', 'the pictures move or they do not');

    const [programs, scenery] = await Promise.all([
        link_programs(gpu, supply.queue),
        Scenery.open(gpu, supply, area),
    ]);

    const stage = new Stage(gpu, programs, atlas, scenery);

    if (still) return { scenery, stage };

    if (scenery.has(area)) {
        await stage.rehearse(rehearse(area), async (pass) => {
            await supply.queue.add(pass);
            await gpu.settle();
        });
    }

    return { scenery, stage };
}

function find_center({ left, low }: Cover): Pair {
    assert(Math.min(left, low) >= 0, 'the words cover less than nothing');
    assert(Math.max(left, low) <= 1, 'the words cover more than the screen');

    return [left, clamp((low + GAP) * 2 - 1 + GROUND_MORE, GROUND_LOW, GROUND_HIGH)];
}

function read_clock(): number {
    return performance.now();
}

function warn(error: unknown): void {
    assert(error !== undefined, 'something went wrong without a reason');
    console.warn('A drawing is missing:', error);
}
