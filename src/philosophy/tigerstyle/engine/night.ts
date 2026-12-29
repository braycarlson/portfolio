import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { CLOCK_RESERVE } from '@/philosophy/engine/gauge';
import { FrameLimiter } from '@/philosophy/engine/limiter';
import { Pace } from '@/philosophy/engine/pace';
import { is_handheld } from '@/philosophy/engine/renderer';
import {
    add,
    at,
    length,
    scale,
    subtract,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { load_scene } from '../scenes';
import { Gpu } from './gpu';
import { Library } from './library';
import { wait_for_frame } from './pace';
import { link_programs } from './programs';
import { Stage } from './stage';
import { create_worker } from './unpacker';
import { create_view, type Shot } from './view';
import type { Cast } from './cast';
import type { Stir } from './ribbon';
import type { Moment } from '../sound/cue';
import type { Load, Now, Picture, Scene } from './scene';

const CHECK_LATER = 4;
const CHECK_SECONDS = 2;
const CHECK_SHARE = 0.7;
const DRAW_BUDGET_MS = 13.2;
const EXCESS_MAX = 1.1;
const FADE_CURVE = 2.2;
const FADE_FRAMES_MAX = 600;
const FADE_SECONDS = 0.6;
const FRAME_SECONDS_MAX = 0.05;
const FRAMES_MAX = 2 ** 40;
const GROWTH_MAX = 2.5;
const LEAN_MOST = 0.5;
const MEASURES = 8;
const MEASURES_ROUGH = 3;
const MEASURES_TURNS = 3;
const MEASURES_TOGETHER = 4;
const MEASURE_MS_MAX = 100;
const MEASURE_MS_MIN = 0.1;
const PIXELS_MAX = 2560 * 1440;
const PIXELS_SHARE_MIN = 0.4;
const PIXELS_UNIT = 800 * 450;
const SETTLE_SLICE_MS = 30;
const SHARE_HANDHELD_MIN = 0.21;
const SHARE_MIN = 0.36;
const SMOKE_DEPTH = 2.6;
const SPEED_MAX = 16;
const STIR_STRENGTH = 0.34;
const WARM_MS = 300;
const WARM_PICTURES = 8;
const WARM_TURNS_MOST = 12;

export interface NightPlace {
    readonly id: string;
    readonly step: number;
}

type Listener = (moment: Moment) => void;

const PLACE_NONE: NightPlace = Object.freeze({ id: '', step: 0 });

export class Night {
    public readonly still: boolean;
    private readonly canvas: HTMLCanvasElement;
    private readonly handheld = is_handheld();
    private readonly library: Library;
    private readonly limiter = new FrameLimiter(this.handheld);
    private readonly pace = new Pace(1, this.handheld, () => this.time_again());
    private readonly stage: Stage;
    private base_ms = 0;
    private casts: readonly Cast[] = [];
    private check_at = CHECK_SECONDS;
    private drawn: Picture | null = null;
    private fade = 0;
    private growth = 1;
    private last = 0;
    private lean: Pair = [0, 0];
    private listener: Listener | null = null;
    private load_ms = 0;
    private place = PLACE_NONE;
    private playing = false;
    private pointer: Vector | null = null;
    private scene: Scene | null = null;
    private share = 1;
    private shown = '';
    private since = 0;
    private sized = 1;
    private started = 0;
    private step = 0;
    private trip_ms = Infinity;
    private whole = 1;

    constructor(canvas: HTMLCanvasElement, library: Library, stage: Stage, still: boolean) {
        assert(canvas.isConnected, 'the canvas is not in the document');
        assert(library !== null, 'the library is null');
        assert(stage !== null, 'the stage is null');
        assert(typeof still === 'boolean', 'the still flag is not a boolean');

        this.canvas = canvas;
        this.library = library;
        this.stage = stage;
        this.still = still;
        this.fit();
    }

    private get budget(): number {
        if (!this.handheld) return DRAW_BUDGET_MS;

        const budget = this.growth * DRAW_BUDGET_MS / CLOCK_RESERVE;
        assert(budget > 0, 'the time budget is not positive');

        return budget;
    }

    private get full(): Pair {
        const wide = Math.max(1, this.canvas.clientWidth);
        const tall = Math.max(1, this.canvas.clientHeight);
        const density = Math.min(devicePixelRatio, 2, Math.sqrt(PIXELS_MAX / (wide * tall)));
        assert(density > 0, 'the pixel density is not positive');

        return [wide * density, tall * density];
    }

    private get guess(): number {
        const { base_ms, load_ms, pixels, scene } = this;
        assert(Math.min(base_ms, load_ms) >= 0, 'the base time or the load time is negative');
        assert(scene !== null, 'the scene is null');

        return base_ms + load_ms * weigh(scene.start, pixels);
    }

    private get pixels(): number {
        const { height, width } = this.canvas;
        assert(Math.min(height, width) > 0, 'the picture size is not positive');

        return height * width;
    }

    private get shine(): number {
        assert(this.fade >= 0, 'the fade is negative');
        assert(this.fade <= 1, 'the fade is greater than 1');

        return smooth(0, 1, this.fade) ** FADE_CURVE;
    }

    public static async open(
        canvas: HTMLCanvasElement,
        still: boolean,
        id: string,
    ): Promise<Night | null> {
        assert(canvas.isConnected, 'the canvas is not in the document');
        assert(typeof still === 'boolean', 'the still flag is not a boolean');
        assert(id.length > 0, 'the scene id is empty');

        const gpu = Gpu.open(canvas, still);

        if (!gpu) return null;

        const library = new Library(gpu, create_worker());
        void Promise.allSettled([load_scene(id, library)]);

        try {
            const stage = new Stage(gpu, await link_programs(gpu), is_handheld());

            return new Night(canvas, library, stage, still || gpu.software);
        } catch (error) {
            library.dispose();

            throw error;
        }
    }

    public dispose(): void {
        this.library.dispose();
        this.place = PLACE_NONE;
        this.playing = false;
    }

    public fit(): void {
        this.share = this.scene && this.load_ms > 0 ? this.find_share(this.scene.peak) : 1;
        this.sized = devicePixelRatio * this.pace.detail;
        this.resize(this.share * this.pace.detail);

        if (this.still) this.redraw();
    }

    public listen(listener: Listener): void {
        assert(this.listener === null, 'a listener is already registered');
        assert(typeof listener === 'function', 'the listener is not a function');

        this.listener = listener;
    }

    public async play(): Promise<void> {
        assert(!this.playing, 'the night is already playing');

        if (this.still) return;

        this.playing = true;
        this.last = await this.limiter.wait();

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            const now = await this.limiter.wait();

            if (!this.playing) break;

            this.tick(now);
        }
    }

    public point(lean: Pair): void {
        assert(Math.abs(lean[0]) <= LEAN_MOST, 'the x coordinate of the pointer is out of range');
        assert(Math.abs(lean[1]) <= LEAN_MOST, 'the y coordinate of the pointer is out of range');

        if (!this.still) this.lean = lean;
    }

    public async prepare(id: string): Promise<void> {
        assert(id.length > 0, 'the scene id is empty');

        await load_scene(id, this.library);
    }

    public async replay(): Promise<void> {
        const { place, scene } = this;

        if (this.still) return;
        if (scene === null) return;
        if (this.shown !== place.id) return;

        this.shown = '';
        await this.change(scene, place.id);
    }

    public async show(place: NightPlace): Promise<void> {
        assert(place.id.length > 0, 'the scene id is empty');
        assert(place.step >= 0, 'the step index is negative');

        this.place = place;

        if (place.id === this.shown) {
            this.since = 0;
            this.step = place.step;

            if (this.still) await this.settle();

            return;
        }

        const scene = await this.load(place.id);

        if (this.place.id === place.id) await this.change(scene, place.id);
    }

    private advance(spent: number): Picture {
        assert(spent >= 0, 'the elapsed time is negative');

        this.since += spent;
        this.started += spent;

        const picture = this.read(spent);
        this.stage.advance(picture, this.read_stir(picture.shot, spent));

        return picture;
    }

    private async change(scene: Scene, id: string): Promise<void> {
        assert(id.length > 0, 'the scene id is empty');
        assert(scene.stills.length > 0, 'the scene has no steps');

        await this.darken();

        if (this.place.id !== id) return;
        if (this.shown === id) return;

        this.enter(scene);

        if (this.still) await this.settle();
    }

    private check(picture: Picture): void {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(this.share <= 1, 'the resolution share is greater than 1');

        if (this.handheld) return;
        if (this.started < this.check_at) return;

        this.check_at *= CHECK_LATER;

        if (this.share === 1) return;
        if (this.pace.detail < 1) return;

        const spent = this.time(picture, 1);

        if (spent < this.guess * CHECK_SHARE) this.estimate(spent);
    }

    private async darken(): Promise<void> {
        for (let frames = 0; frames < FADE_FRAMES_MAX; frames += 1) {
            if (this.fade <= 0) break;
            if (!this.playing) break;

            await wait_for_frame();
        }
    }

    private enter(scene: Scene): void {
        assert(scene.stills.length > 0, 'the scene has no steps');
        assert(scene.peak.pixels > 0, 'the peak pixel load is not positive');

        this.casts = [];
        this.check_at = CHECK_SECONDS;
        this.drawn = null;
        this.scene = scene;
        this.shown = this.place.id;
        this.since = 0;
        this.started = 0;
        this.step = this.place.step;
        this.pace.change();
        this.stage.clear();

        if (this.still) return;

        if (this.guess > 0) {
            this.fit();
        } else {
            this.measure({ ...this.read(0), haze: 1 }, scene);

            if (this.handheld) this.foresee(scene);
        }
    }

    private estimate(spent: number): void {
        assert(spent > 0, 'the draw time is not positive');
        assert(this.scene !== null, 'the scene is null');

        this.base_ms = 0;
        this.load_ms = spent / weigh(this.scene.start, this.pixels);
        this.fit();
    }

    private find_share({ fixed, pixels }: Load): number {
        assert(this.load_ms > 0, 'the load time is not positive');
        assert(fixed >= 0, 'the fixed time is negative');
        assert(pixels > 0, 'the pixel load is not positive');

        const { budget } = this;
        const [wide, tall] = this.full;
        const left = budget - this.base_ms - this.load_ms * fixed;
        const room = Math.max(budget * PIXELS_SHARE_MIN, left);
        const count = room / (this.load_ms * pixels) * PIXELS_UNIT;

        return clamp(Math.sqrt(count / (wide * tall)), SHARE_MIN, 1);
    }

    private foresee({ peak }: Scene): void {
        assert(this.handheld, 'the device is not handheld');
        assert(this.growth === 1, 'the growth factor of the budget is not 1');
        assert(peak.pixels > 0, 'the peak pixel load is not positive');

        if (this.load_ms === 0) return;

        this.growth = GROWTH_MAX;
        this.fit();

        const [wide, tall] = this.full;
        const count = wide * tall * this.share ** 2;
        const fixed = this.base_ms + this.load_ms * peak.fixed;
        const whole = this.load_ms * peak.pixels * count / PIXELS_UNIT;
        this.pace.expect({ fixed: CLOCK_RESERVE * fixed, whole: CLOCK_RESERVE * whole });
        this.fit();
    }

    private async load(id: string): Promise<Scene> {
        assert(id.length > 0, 'the scene id is empty');

        try {
            return await load_scene(id, this.library);
        } catch (error) {
            if (this.place.id === id) this.place = PLACE_NONE;

            throw error;
        }
    }

    private measure(picture: Picture, { start }: Scene): void {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(start.pixels > 0, 'the start pixel load is not positive');
        assert(this.guess === 0, 'the estimated draw time is not 0');

        if (this.handheld) this.warm_up(picture);

        this.estimate(this.time(picture, MEASURES_ROUGH));

        if (this.share === 1) return;

        const together = this.handheld ? MEASURES_TOGETHER : 1;
        const slow = this.time(picture, MEASURES, together);
        const more = weigh(start, this.pixels);
        this.resize(SHARE_MIN);
        const less = weigh(start, this.pixels);

        if (less < more) {
            const quick = this.time(picture, MEASURES, together);
            this.load_ms = Math.max(0, slow - quick) / (more - less);
            this.base_ms = Math.max(0, quick - this.load_ms * less);
        }

        this.fit();

        for (let turn = 0; turn < MEASURES_TURNS; turn += 1) {
            const spent = this.time(picture, MEASURES, together);
            const excess = spent / this.guess;

            if (Math.max(excess, 1 / excess) < EXCESS_MAX) {
                this.load_ms *= excess;
                this.fit();

                return;
            }

            this.estimate(spent);
        }
    }

    private read(spent: number): Picture {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(this.scene !== null, 'the scene is null');
        assert(this.step < this.scene.stills.length, 'the step index is out of range');

        const now: Now = {
            aspect: this.canvas.width / this.canvas.height,
            lean: this.lean,
            since: this.since,
            spent,
            started: this.started,
            step: this.step,
        };

        if (this.since <= spent) for (const cast of this.casts) cast.soften();

        const picture = this.scene.play(now);
        this.soften(picture, spent);

        return picture;
    }

    private read_stir(shot: Shot, spent: number): Stir {
        assert(shot.angle > 0, 'the angle of the shot is not positive');
        assert(spent >= 0, 'the elapsed time is negative');

        const aspect = this.canvas.width / this.canvas.height;
        const { ahead, eye, lens, right, up } = create_view(shot, aspect);
        const across = (this.lean[0] * 2 - lens[2]) * lens[0];
        const above = (this.lean[1] * 2 - lens[3]) * lens[1];
        const way = add(ahead, add(scale(right, across), scale(up, above)));
        const place = add(eye, scale(way, (SMOKE_DEPTH - eye[2]) / way[2]));
        const path = this.pointer ? subtract(place, this.pointer) : VECTOR_ZERO;
        const moved = scale(path, 1 / Math.max(spent, 0.001));
        this.pointer = place;

        return {
            place,
            strength: STIR_STRENGTH,
            way: scale(moved, Math.min(1, SPEED_MAX / Math.max(length(moved), 0.001))),
        };
    }

    private redraw(): void {
        if (this.scene) this.stage.draw(this.read(0), this.shine);
    }

    private resize(share: number): void {
        assert(share > 0, 'the resolution share is not positive');
        assert(share <= 1, 'the resolution share is greater than 1');

        const [wide, tall] = this.full;
        const least = this.handheld ? SHARE_HANDHELD_MIN : SHARE_MIN;
        const scale = Math.max(least, share);
        const [height, width] = [Math.round(tall * scale), Math.round(wide * scale)];
        this.whole = wide * tall;

        if (this.canvas.width !== width) this.canvas.width = width;
        if (this.canvas.height !== height) this.canvas.height = height;
    }

    private async settle(): Promise<void> {
        const { place, scene } = this;

        if (!scene) return;
        if (this.shown !== place.id) return;

        const seconds = at(scene.stills, place.step);
        const steps = Math.ceil(seconds / FRAME_SECONDS_MAX);
        let rested = performance.now();

        for (let step = 0; step < steps; step += 1) {
            if (performance.now() - rested > SETTLE_SLICE_MS) rested = await wait_for_frame();
            if (this.place !== place) return;

            this.advance(seconds / steps);
        }

        this.fade = 1;
        this.redraw();
    }

    private soften({ casts }: Picture, spent: number): void {
        assert(casts.length > 0, 'the list of casts is empty');
        assert(spent >= 0, 'the elapsed time is negative');

        const opens = this.started <= spent;
        this.casts = casts;

        for (const cast of casts) {
            if (opens) cast.clear();

            cast.settle(spent);
        }
    }

    private tell({ clock, time }: Picture, leaving: boolean): void {
        assert(clock >= 0, 'the step time is negative');
        assert(time >= 0, 'the time is negative');
        assert(typeof leaving === 'boolean', 'the leaving flag is not a boolean');

        this.listener?.({
            clock,
            id: this.shown,
            leaving,
            since: this.since,
            started: this.started,
            step: this.step,
            still: false,
            world: time,
        });
    }

    private tick(now: number): void {
        assert(Number.isFinite(now), 'the current time is not finite');

        const stall = Math.max(0, now - this.last);
        const spent = Math.min(stall / 1000, FRAME_SECONDS_MAX);
        const leaving = this.shown !== this.place.id;
        this.last = now;
        this.fade = clamp(this.fade + (leaving ? -1 : 1) * spent / FADE_SECONDS, 0, 1);
        this.watch_pace(stall);

        if (!this.scene) return;

        const picture = this.advance(spent);
        this.check(picture);
        this.stage.draw(picture, this.shine);
        this.drawn = picture;
        this.tell(picture, leaving);
    }

    private time(picture: Picture, rounds: number, together = 1): number {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(rounds > 0, 'the number of rounds is not positive');
        assert(together > 0, 'the number of frames per round is not positive');

        let began = Infinity;
        let least = Infinity;
        this.stage.finish();
        this.time_trip();

        for (let count = 0; count < rounds; count += 1) {
            const from = performance.now();

            if (from - began > MEASURE_MS_MAX) break;

            for (let drawn = 0; drawn < together; drawn += 1) {
                this.stage.draw(picture, this.shine);
            }

            this.stage.finish();

            const until = performance.now();
            began = Math.min(began, until);
            least = Math.min(least, until - from);
            this.time_trip();
        }

        assert(least < Infinity, 'no draw time was measured');

        return Math.max(MEASURE_MS_MIN, (least - this.trip_ms) / together);
    }

    private time_again(): number {
        if (this.drawn === null) return 0;

        this.fit();

        return this.time(this.drawn, 1);
    }

    private time_trip(): void {
        const from = performance.now();
        this.stage.finish();
        this.trip_ms = Math.min(this.trip_ms, performance.now() - from);
    }

    private warm_up(picture: Picture): void {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(this.load_ms === 0, 'the load time is not 0');

        const from = performance.now();
        this.resize(SHARE_MIN);

        for (let turn = 0; turn < WARM_TURNS_MOST; turn += 1) {
            if (performance.now() - from >= WARM_MS) break;

            for (let count = 0; count < WARM_PICTURES; count += 1) {
                this.stage.draw(picture, this.shine);
            }

            this.stage.finish();
        }

        this.fit();
    }

    private watch_pace(stall: number): void {
        assert(stall >= 0, 'the stall time is negative');
        assert(this.playing, 'the night is not playing');

        this.pace.resize(this.whole);

        if (this.library.take_work()) this.pace.skip();
        else this.pace.note(stall);

        if (devicePixelRatio * this.pace.detail !== this.sized) this.fit();
    }
}

function weigh({ fixed, pixels }: Load, count: number): number {
    assert(fixed >= 0, 'the fixed time is negative');
    assert(pixels > 0, 'the pixel load is not positive');
    assert(count > 0, 'the number of pixels is not positive');

    return fixed + pixels * count / PIXELS_UNIT;
}
