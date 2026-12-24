import { clamp } from '@/explainers/engine/easing';
import {
    add,
    at,
    length,
    scale,
    subtract,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { load_scene } from '../scenes';
import { Gpu } from './gpu';
import { Library } from './library';
import { wait_for_frame } from './pace';
import { link_programs } from './programs';
import { Stage } from './stage';
import { create_view, type Shot } from './view';
import type { Cast } from './cast';
import type { Stir } from './ribbon';
import type { Moment } from '../sound/cue';
import type { Now, Picture, Scene } from './scene';

const DRAW_BUDGET_MS = 11;
const FADE_SECONDS = 0.45;
const FRAME_SECONDS = 1 / 60;
const FADE_FRAMES_MAX = FADE_SECONDS / FRAME_SECONDS * 4;
const FRAME_SECONDS_MAX = 0.05;
const FRAMES_MAX = 2 ** 40;
const MEASURES = 8;
const MEASURE_MS_MAX = 500;
const PIXELS_MAX = 2560 * 1440;
const SETTLE_SLICE_MS = 30;
const SHARE_MIN = 0.36;
const SLOW_FRAMES = 45;
const SLOW_SECONDS = 1 / 42;
const SLOW_SHARE = 0.84;
const SMOKE_DEPTH = 2.6;
const SPEED_MAX = 16;
const STIR_STRENGTH = 0.34;

export interface NightPlace {
    readonly id: string;
    readonly step: number;
}

type Listener = (moment: Moment) => void;

const PLACE_NONE: NightPlace = Object.freeze({ id: '', step: 0 });

export class Night {
    public readonly still: boolean;
    private readonly canvas: HTMLCanvasElement;
    private readonly library: Library;
    private readonly stage: Stage;
    private casts: readonly Cast[] = [];
    private cost = 0;
    private fade = 0;
    private last = 0;
    private lean: Pair = [0, 0];
    private listener: Listener | null = null;
    private place = PLACE_NONE;
    private playing = false;
    private pointer: Vector | null = null;
    private scene: Scene | null = null;
    private shown = '';
    private since = 0;
    private slow = 0;
    private started = 0;
    private strain = 1;

    constructor(canvas: HTMLCanvasElement, library: Library, stage: Stage, still: boolean) {
        assert(canvas.isConnected, 'the canvas is not on the page');
        assert(library !== null, 'the night has no props');
        assert(stage !== null, 'the night has no stage');
        assert(typeof still === 'boolean', 'the page is still or it moves');

        this.canvas = canvas;
        this.library = library;
        this.stage = stage;
        this.still = still;
        this.fit();
    }

    public static async open(canvas: HTMLCanvasElement, still: boolean): Promise<Night | null> {
        assert(canvas.isConnected, 'the canvas is not on the page');
        assert(typeof still === 'boolean', 'the page is still or it moves');

        const gpu = Gpu.open(canvas);

        if (!gpu) return null;

        const stage = new Stage(gpu, await link_programs(gpu));

        return new Night(canvas, new Library(gpu), stage, still || gpu.software);
    }

    public dispose(): void {
        this.playing = false;
    }

    public fit(): void {
        const wide = Math.max(1, this.canvas.clientWidth);
        const tall = Math.max(1, this.canvas.clientHeight);
        const most = Math.sqrt(PIXELS_MAX / (wide * tall));
        const density = Math.min(devicePixelRatio, 2, most);
        const cost = this.cost * wide * tall * density * density * this.strain;
        const share = cost > 0 ? clamp(Math.sqrt(DRAW_BUDGET_MS / cost), SHARE_MIN, 1) : 1;
        this.canvas.width = Math.round(wide * density * share);
        this.canvas.height = Math.round(tall * density * share);

        if (this.still) this.redraw();
    }

    public listen(listener: Listener): void {
        assert(this.listener === null, 'somebody listens already');
        assert(typeof listener === 'function', 'nobody listens');

        this.listener = listener;
    }

    public async play(): Promise<void> {
        assert(!this.playing, 'the night is already playing');

        if (this.still) return;

        this.playing = true;
        this.last = await wait_for_frame();

        for (let frame = 0; frame < FRAMES_MAX; frame += 1) {
            const now = await wait_for_frame();

            if (!this.playing) break;

            this.tick(now);
        }
    }

    public point(lean: Pair): void {
        assert(Math.abs(lean[0]) <= 1, 'the pointer is off the page');

        if (!this.still) this.lean = lean;
    }

    public async prepare(id: string): Promise<void> {
        assert(id.length > 0, 'a scene has a name');

        await load_scene(id, this.library);
    }

    public async replay(): Promise<void> {
        const { place, scene } = this;

        if (this.still) return;
        if (scene === null) return;
        if (this.shown !== place.id) return;

        this.shown = '';
        await this.darken();

        if (this.place.id === place.id) this.enter(scene);
    }

    public async show(place: NightPlace): Promise<void> {
        assert(place.id.length > 0, 'a scene has a name');
        assert(place.step >= 0, 'the steps are counted from zero');

        const moved = place.id !== this.place.id;
        this.place = place;

        if (!moved) {
            this.since = 0;

            if (this.still) await this.settle();

            return;
        }

        const scene = await this.load(place.id);

        if (this.place.id !== place.id) return;

        if (!this.still) await this.darken();

        if (this.place.id !== place.id) return;

        this.enter(scene);

        if (this.still) await this.settle();
    }

    private advance(spent: number): Picture {
        assert(spent >= 0, 'time ran backwards');

        this.since += spent;
        this.started += spent;

        const picture = this.read(spent);
        this.stage.advance(picture, this.read_stir(picture.shot, spent));

        return picture;
    }

    private async darken(): Promise<void> {
        for (let frames = 0; frames < FADE_FRAMES_MAX; frames += 1) {
            if (this.fade <= 0) break;

            await wait_for_frame();
        }
    }

    private enter(scene: Scene): void {
        assert(scene.stills.length > 0, 'a scene has at least one step');

        const first = this.scene === null;
        this.casts = [];
        this.scene = scene;
        this.shown = this.place.id;
        this.since = 0;
        this.started = 0;
        this.stage.clear();

        if (this.still) return;
        if (first) this.measure();
    }

    private async load(id: string): Promise<Scene> {
        assert(id.length > 0, 'a scene has a name');

        try {
            return await load_scene(id, this.library);
        } catch (error) {
            if (this.place.id === id) this.place = PLACE_NONE;

            throw error;
        }
    }

    private measure(): void {
        const picture = { ...this.read(0), haze: 1 };
        const began = performance.now();
        let least = Infinity;

        for (let count = 0; count < MEASURES; count += 1) {
            const from = performance.now();

            if (from - began > MEASURE_MS_MAX) break;

            this.stage.draw(picture, 1);
            this.stage.finish();
            least = Math.min(least, performance.now() - from);
        }

        this.cost = least / (this.canvas.width * this.canvas.height);
        this.fit();
    }

    private read(spent: number): Picture {
        assert(spent >= 0, 'time ran backwards');
        assert(this.scene !== null, 'there is no scene to play');

        const now: Now = {
            aspect: this.canvas.width / this.canvas.height,
            lean: this.lean,
            since: this.since,
            spent,
            started: this.started,
            step: Math.min(this.place.step, this.scene.stills.length - 1),
        };

        if (this.since <= spent) for (const cast of this.casts) cast.soften();

        const picture = this.scene.play(now);
        this.soften(picture, spent);

        return picture;
    }

    private read_stir(shot: Shot, spent: number): Stir {
        assert(shot.angle > 0, 'a shot has an angle');
        assert(spent >= 0, 'time ran backwards');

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
        if (this.scene) this.stage.draw(this.read(0), this.fade);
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
        assert(casts.length > 0, 'there is nobody to draw');
        assert(spent >= 0, 'time ran backwards');

        const opens = this.started <= spent;
        this.casts = casts;

        for (const cast of casts) {
            if (opens) cast.clear();

            cast.settle(spent);
        }
    }

    private tell({ clock, time }: Picture, leaving: boolean): void {
        assert(clock >= 0, 'a step has begun');
        assert(time >= 0, 'time ran backwards');
        assert(typeof leaving === 'boolean', 'the scene stays or it goes');

        this.listener?.({
            clock,
            id: this.shown,
            leaving,
            since: this.since,
            started: this.started,
            step: this.place.step,
            still: false,
            world: time,
        });
    }

    private tick(now: number): void {
        assert(Number.isFinite(now), 'the time is not a number');

        const spent = clamp((now - this.last) / 1000, 0, FRAME_SECONDS_MAX);
        const leaving = this.shown !== this.place.id;
        this.last = now;
        this.fade = clamp(this.fade + (leaving ? -1 : 1) * spent / FADE_SECONDS, 0, 1);

        if (this.scene) {
            const picture = this.advance(spent);
            this.stage.draw(picture, this.fade);
            this.tell(picture, leaving);
        }

        this.watch_pace(spent);
    }

    private watch_pace(spent: number): void {
        assert(spent >= 0, 'time ran backwards');

        this.slow = clamp(this.slow + (spent > SLOW_SECONDS ? 1 : -2), 0, SLOW_FRAMES);

        if (this.slow < SLOW_FRAMES) return;

        this.slow = 0;
        this.strain /= SLOW_SHARE ** 2;
        this.fit();
    }
}
