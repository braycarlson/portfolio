import { assert } from '@/assert';
import { describe_bounds } from './bounds';
import { Camera, find_water, project, type Look } from './camera';
import { FrameClock } from './clock';
import { ElementCurtain, PictureCurtain, type Curtain } from './curtain';
import { clamp } from './easing';
import { find_lasting_price, time_drawing } from './gauge';
import { Gpu } from './gpu';
import { FrameLimiter } from './limiter';
import { MEASURES } from './measures';
import { Pace } from './pace';
import { Picture, type KitPrograms, type PictureFrame } from './picture';
import { Playback, type Moment } from './playback';
import { Programs } from './programs';
import { create_random } from './random';
import { is_handheld } from './renderer';
import { Rest } from './rest';
import { Trial } from './trial';
import { at, turn_vector, type Pair } from './vector';
import { Warmup } from './warmup';
import { World } from './world';
import type { Take } from './cues';
import type { Layout } from './framing';
import type { Uniforms } from './gpu';
import type { Mover } from './mover';
import type { SceneSource } from './scene';

const CHASE_MILLISECONDS = 10;
const DETAIL_SOFTWARE = 0.2;
const HUSH_FRAMES = 4;
const LIFT_FRAMES = 2;
const PIXELS_MAX = 8.3e6;
const RIPPLE_MAX = 0.022;
const STIR_SECONDS = 0.045;
const SCALE_MAX = 2;
const STROKE_FASTEST = 60;
const STROKE_LENGTH = 150;

export interface Heard extends Take {
    readonly lamp: number;
    readonly look: Look;
    readonly pace: number;
    readonly total: number;
}

export interface StageOptions {
    readonly canvas: HTMLCanvasElement;
    readonly measure: () => Layout;
    readonly on_anchors: (spots: readonly Pair[], active: number | null) => void;
    readonly on_end: () => void;
    readonly on_fail: (error: unknown) => void;
    readonly on_heard: (heard: Heard) => void;
    readonly on_played: (share: number) => void;
    readonly on_wait: (waiting: boolean) => void;
    readonly sources: readonly SceneSource[];
}

interface Request {
    readonly moment: Moment;
    readonly source: SceneSource;
}

interface Showing {
    readonly kit: KitPrograms;
    readonly playback: Playback;
    readonly source: SceneSource;
}

function find_room({ 'clientHeight': tall, 'clientWidth': wide }: HTMLCanvasElement): Pair {
    assert(tall >= 0, 'the height of the canvas is negative');
    assert(wide >= 0, 'the width of the canvas is negative');

    return [Math.max(1, wide), Math.max(1, tall)];
}

function find_span({ size, turn }: Mover): Pair {
    assert(size >= 0, 'the size of the cube is negative');
    assert(turn.length === 4, 'the rotation of the cube does not have 4 components');

    const axes = [turn_vector([1, 0, 0], turn), turn_vector([0, 1, 0], turn)];
    const sides = [...axes, turn_vector([0, 0, 1], turn)];
    const tall = sides.reduce((sum, side) => sum + Math.abs(side[1]), 0);
    const wide = sides.reduce((sum, side) => sum + Math.abs(side[2]), 0);

    return [size * tall, size * wide];
}

export class Stage {
    private readonly calm: MediaQueryList;
    private readonly camera = new Camera();
    private readonly curtain: Curtain;
    private drawn: WebGLSync | null = null;
    private ended = false;
    private falls = 0;
    private readonly gpu: Gpu;
    private readonly handheld: boolean;
    private held = false;
    private lifting = 0;
    private readonly limiter: FrameLimiter;
    private readonly listeners = new AbortController();
    private look: Look | null = null;
    private moment: Moment = { seconds: 0, step: 0 };
    private readonly options: StageOptions;
    private readonly pace: Pace;
    private paused = false;
    private picture: Picture | null = null;
    private readonly programs: Programs;
    private readonly random = create_random(5);
    private rated: boolean;
    private rating: Promise<void> | null = null;
    private request: Request | null = null;
    private readonly rest = new Rest();
    private room: Pair;
    private showing: Showing | null = null;
    private readonly software: boolean;
    private stale = true;
    private stirred = 0;
    private stroke = 0;
    private warmup: Warmup | null = null;
    private readonly world: World;

    constructor(gpu: Gpu, options: StageOptions) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(options.canvas.isConnected, 'the canvas is not in the document');
        assert(options.sources.length > 0, 'the list of scene sources is empty');

        const { canvas, sources } = options;
        const { software } = gpu;
        const multipass = gpu.mobile || is_handheld();
        this.calm = matchMedia('(prefers-reduced-motion: reduce)');
        this.curtain = multipass ? new PictureCurtain(canvas) : new ElementCurtain(canvas);
        this.gpu = gpu;
        this.handheld = multipass;
        this.limiter = new FrameLimiter(multipass);
        this.options = options;
        this.pace = new Pace(software ? DETAIL_SOFTWARE : 1, multipass, () => this.time());
        this.programs = new Programs(gpu, sources.map(({ kit }) => kit), multipass);
        this.rated = software || !multipass;
        this.room = find_room(canvas);
        this.software = software;
        this.world = new World();
        this.listen();
        this.run().catch((error: unknown) => this.fail(error));
    }

    private get hidden(): boolean {
        return this.request ? this.curtain.settled : false;
    }

    private get idle(): boolean {
        if (this.request) return false;
        if (this.lifting > 0) return false;
        if (this.rest.deep) return this.tired;

        return this.warmup ? this.still || this.warmup.free : false;
    }

    private get sharp(): number {
        const [wide, tall] = this.room;
        const area = Math.max(1, wide * tall);
        const sharp = Math.min(SCALE_MAX, devicePixelRatio, Math.sqrt(PIXELS_MAX / area));
        assert(sharp > 0, 'the pixel ratio is not positive');

        return sharp;
    }

    private get still(): boolean {
        return [this.calm.matches, this.held, this.paused, this.rest.deep].includes(true);
    }

    private get tired(): boolean {
        const { ended, handheld, programs, request, warmup } = this;

        if (!handheld) return false;
        if (!ended) return false;
        if (request) return false;

        return warmup?.free ? false : programs.left > 0;
    }

    private get unrated(): boolean {
        if (this.calm.matches) return false;

        return this.rated ? false : this.lifting > 0;
    }

    private get waits(): boolean {
        if (this.calm.matches) return false;
        if (this.handheld) return false;

        return this.warmup ? !this.warmup.over : false;
    }

    private advance(playback: Playback, elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(!playback.seeking, 'the playback is still seeking');

        if (this.still) return;

        this.stale = true;
        playback.advance(elapsed);

        if (this.request) return;

        this.options.on_played(playback.share);

        if (!playback.over) return;
        if (this.ended) return;

        this.ended = true;
        this.options.on_end();
    }

    private ask(source: SceneSource, moment: Moment): void {
        assert(typeof source.scene === 'function', 'the scene class is not a function');
        assert(moment.step >= 0, 'the step index is negative');

        if (!this.request) this.drop();
        if (!this.showing) this.programs.request(source.kit);

        this.request = { moment, source };
        this.showing?.playback.stay();
        this.stale = true;
        this.options.on_played(0);
        this.options.on_wait(true);
    }

    private begin(moment: Moment, cuts: boolean): void {
        assert(this.showing !== null, 'the stage has no current scene');
        assert(moment.step >= 0, 'the step index is negative');
        assert(typeof cuts === 'boolean', 'the cuts flag is not a boolean');

        const { playback } = this.showing;
        this.ended = false;
        this.moment = moment;
        this.stale = true;
        this.options.on_wait(false);

        if (this.held) return;

        if (this.calm.matches) {
            playback.still(moment.step);
            this.options.on_played(1);
        } else if (cuts) {
            playback.seek(moment);
        } else {
            playback.begin(moment.step);
        }
    }

    private change({ moment, source }: Request): void {
        assert(typeof source.scene === 'function', 'the scene class is not a function');
        assert(moment.step >= 0, 'the step index is negative');

        const fades = this.handheld ? !this.curtain.settled : false;
        this.falls += fades ? 0 : 1;

        if (this.falls < HUSH_FRAMES) return;

        this.programs.request(source.kit);
        const kit = this.programs.find_kit(source.kit);

        if (!this.curtain.settled) return;
        if (!kit) return;

        this.warmup ??= new Warmup(this.programs.left, this.gpu.busy);
        this.held = this.waits;
        const { calm, camera, curtain, options, programs, world } = this;
        const { measure, sources } = options;
        curtain.prepare(calm.matches);
        programs.look_from(sources.indexOf(source));
        const playback = new Playback({ camera, measure, scene: source.scene, world });
        this.showing = { kit, playback, source };
        this.request = null;
        this.drawn = null;
        this.lifting = LIFT_FRAMES;
        this.pace.change();
        this.begin(moment, true);
    }

    private chase(playback: Playback): void {
        assert(playback.seeking, 'the playback is not seeking');
        assert(!this.held, 'the stage is still waiting for the programs');

        playback.chase(CHASE_MILLISECONDS);

        if (playback.seeking) return;

        this.pace.rest();
        this.stale = true;
    }

    private compose({ kit, playback }: Showing, look: Look): PictureFrame {
        assert(kit.scene.slots.length > 0, 'the scene program has no uniforms');
        assert(playback.step >= 0, 'the step index is negative');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');

        const { focus, scene } = playback;

        return {
            fade: this.curtain.light,
            grain: this.calm.matches ? 0 : this.world.time,
            kit,
            look,
            sparks: scene.sparks,
            uniforms: {
                ...this.gather(),
                ...describe_bounds(scene.bounds),
                ...scene.uniforms,
                u_focus: focus,
            },
            world: this.world,
        };
    }

    private draw(showing: Showing, look: Look): void {
        assert(showing.playback.step >= 0, 'the step index is negative');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');

        this.picture?.draw(this.compose(showing, look));

        const { scene } = showing.playback;
        const [wide, tall] = this.room;

        const spots = scene.anchors.map(({ edge, middle }) => {
            const [x] = project(look, middle);
            const [, y] = project(look, edge);

            return [(x + 1) * wide / 2, (1 - y) * tall / 2] as const;
        });

        this.options.on_anchors(spots, scene.active);
    }

    private drop(): void {
        assert(this.request === null, 'a scene change is still pending');

        this.falls = this.showing ? 0 : HUSH_FRAMES;
        this.curtain.close(this.calm.matches);
    }

    private fail(error: unknown): void {
        assert(error !== undefined, 'the error is undefined');

        if (this.gpu.gl.isContextLost()) return;

        this.listeners.abort();
        this.options.on_fail(error);
    }

    private fit(): void {
        const { canvas } = this.options;
        const [wide, tall] = this.room;
        const scale = this.sharp * this.pace.detail;
        const width = Math.max(2, Math.round(wide * scale));
        const height = Math.max(2, Math.round(tall * scale));
        const same = canvas.width === width ? canvas.height === height : false;

        if (same) return;

        canvas.width = width;
        canvas.height = height;
        this.picture?.resize(width, height, height / tall);
        this.stale = true;
    }

    private gather(): Uniforms {
        const { balls_seen: seen, cube, stones } = this.world;
        assert(seen.length <= MEASURES.ball_total, 'the number of balls exceeds the capacity');

        const packed = new Float32Array(MEASURES.ball_total * 4);
        const turns = new Float32Array(MEASURES.ball_total * 4);
        packed.set(seen.flatMap(({ size, spot }) => [...spot, size]));
        turns.set(seen.flatMap(({ turn }) => [...turn]));
        const { shining } = stones;
        const lit = new Float32Array(MEASURES.stone_total * 4);
        lit.set(shining.flat());

        return {
            u_ball_count: seen.length,
            u_ball_turns: turns,
            u_balls: packed,
            u_cube: [...cube.spot, cube.size],
            u_cube_span: find_span(cube),
            u_cube_turn: cube.turn,
            u_lit: lit,
            u_lit_count: shining.length,
            u_stone_count: stones.count,
            u_stone_span: stones.span,
            u_stone_turns: stones.turns,
            u_stones: stones.spots,
        };
    }

    private hear({ scene }: Playback, look: Look): void {
        assert(scene.light >= 0, 'the light level of the scene is negative');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');

        const { lamp, pace, pond, stones } = this.world;
        assert(pace > 0, 'the pace is not positive');

        this.options.on_heard({
            ...pond.cues.take(),
            lamp: lamp * scene.light,
            look,
            pace,
            total: Math.max(1, stones.total),
        });
    }

    private hold(seconds: number): void {
        assert(seconds >= 0, 'the number of seconds is negative');
        assert(this.held, 'the stage is not waiting for the programs');

        this.warmup?.note(seconds, this.programs.left);

        if (this.waits) return;

        this.held = false;
        this.pace.rest();
        this.begin(this.moment, true);

        if (this.lifting === 0) this.raise();
    }

    private keep_pace(stall: number): void {
        assert(stall >= 0, 'the stall time is negative');

        if (this.software) return;
        if (this.still) return;

        const [wide, tall] = this.room;
        this.pace.resize(Math.max(1, wide * tall) * this.sharp ** 2);
        this.pace.note(stall);
    }

    private lift(): void {
        assert(this.request === null, 'a scene change is still pending');
        assert(this.lifting >= 0, 'the number of frames before the curtain opens is negative');

        if (this.lifting === 0) return;

        const drawn = this.drawn ? this.gpu.is_past(this.drawn) : false;
        this.lifting -= drawn ? 1 : 0;

        if (this.lifting === 0) this.raise();
    }

    private listen(): void {
        const { canvas } = this.options;
        const { signal } = this.listeners;
        addEventListener('pointermove', (event) => this.stir(event), { signal });

        document.documentElement.addEventListener(
            'pointerleave',
            () => this.camera.lean_to([0, 0]),
            { signal },
        );

        const observer = new ResizeObserver(() => { this.room = find_room(canvas); });
        observer.observe(canvas);
        signal.addEventListener('abort', () => observer.disconnect());
        this.calm.addEventListener('change', () => this.restart(), { signal });
        canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), { signal });
        canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal });
    }

    private raise(): void {
        assert(this.showing !== null, 'the stage has no current scene');
        assert(this.lifting === 0, 'the first frames are not drawn yet');

        if (this.held) {
            this.curtain.dawn();
        } else {
            this.curtain.open(this.calm.matches);
        }
    }

    private async rate(picture: Picture, frame: PictureFrame): Promise<void> {
        assert(!this.rated, 'the drawing time is already measured');
        assert(this.lifting > 0, 'the curtain is not closed');
        assert(this.picture === picture, 'the picture is not the current picture');
        assert(frame.kit.scene.slots.length > 0, 'the scene program has no uniforms');

        const { gpu, options, pace, room } = this;
        const { height, width } = options.canvas;
        const trial = new Trial(gpu, picture, { density: height / room[1], frame, height, width });
        const price = await find_lasting_price(trial);

        if (gpu.gl.isContextLost()) return;

        trial.restore();
        this.rated = true;

        if (!document.hidden) pace.expect(price);
    }

    private restart(): void {
        if (!this.showing) return;

        this.ask(this.showing.source, { seconds: 0, step: this.moment.step });
    }

    private async run(): Promise<void> {
        const { limiter, listeners: { signal } } = this;
        let last = await limiter.wait();
        const clock = new FrameClock(last);
        assert(!signal.aborted, 'the signal is already aborted');

        while (!signal.aborted) {
            const now = await limiter.wait();
            this.show_frame(Math.max(0, now - last), clock.advance(now));
            last = now;

            if (this.rating) {
                await this.rating;
                this.rating = null;
                last = await limiter.wait();
            }
        }
    }

    private show_frame(stall: number, even: number): void {
        assert(stall >= 0, 'the stall time is negative');
        assert(even >= 0, 'the smoothed elapsed time is negative');

        if (this.listeners.signal.aborted) return;

        this.programs.advance(false);
        this.programs.advance(this.idle);

        if (!this.picture) {
            const shared = this.programs.find_shared();

            if (!shared) return;

            const { canvas } = this.options;
            const { table } = this.world.pond.ripples;
            this.picture = new Picture(this.gpu, shared, table, this.random);
            const [wide, tall] = [Math.max(2, canvas.width), Math.max(2, canvas.height)];
            this.picture.resize(wide, tall, tall / this.room[1]);
        }

        this.fit();

        if (this.request) {
            this.change(this.request);
        } else if (this.held) {
            this.lift();
            this.hold(stall / 1000);
        } else {
            this.keep_pace(stall);
            this.fit();
            this.watch(stall / 1000);
            this.lift();
        }

        if (!this.showing) return;
        if (this.hidden) return;

        this.show_picture(this.showing, clamp(even / 1000, 0, 0.1));
    }

    private show_picture(showing: Showing, elapsed: number): void {
        assert(this.picture !== null, 'the picture is null');
        assert(showing.kit.scene.slots.length > 0, 'the scene program has no uniforms');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { playback } = showing;

        if (playback.moved) {
            this.stale = true;

            if (this.still) playback.settle();
        }

        if (playback.seeking) {
            this.chase(playback);

            if (playback.seeking) return;
        } else {
            this.advance(playback, this.rest.advance(elapsed, this.tired));
        }

        if (this.curtain.advance(elapsed)) this.stale = true;
        if (!this.stale) return;

        this.look = playback.look;

        if (this.unrated) {
            this.rating = this.rate(this.picture, this.compose(showing, this.look));

            return;
        }

        this.stale = false;
        this.hear(playback, this.look);
        this.draw(showing, this.look);
        this.drawn ??= this.gpu.mark();
    }

    private stir(event: PointerEvent): void {
        assert(Number.isFinite(event.clientX + event.clientY), 'the pointer position is invalid');

        assert(
            Number.isFinite(event.movementX + event.movementY),
            'the movement of the pointer is not finite',
        );

        const x = clamp(event.clientX / innerWidth * 2 - 1, -1, 1);
        const y = clamp(1 - event.clientY / innerHeight * 2, -1, 1);
        const speed = Math.hypot(event.movementX, event.movementY);
        this.camera.lean_to([x, y]);

        if (!this.look) return;
        if (this.still) return;
        if (speed <= 1) return;

        if (this.world.time - this.stirred < STIR_SECONDS) return;

        const spot = find_water(this.look, [x, y]);
        const strength = Math.min(RIPPLE_MAX, speed * 0.0011);
        this.stirred = this.world.time;

        if (!spot) return;

        const { pond } = this.world;
        pond.ripple(spot[0], spot[1], 0.36, strength);
        this.stroke += speed;

        if (this.stroke < STROKE_LENGTH) return;

        this.stroke = 0;
        pond.cues.add('stir', [spot[0], 0, spot[1]], clamp(speed / STROKE_FASTEST, 0.25, 1));
    }

    private time(): number {
        const { gpu, look, picture, showing } = this;

        if (!look) return 0;
        if (!picture) return 0;
        if (!showing) return 0;

        this.fit();
        const frame = this.compose(showing, look);

        return time_drawing(() => picture.draw(frame), () => gpu.wait());
    }

    private watch(seconds: number): void {
        assert(seconds >= 0, 'the number of seconds is negative');

        if (!this.handheld) return;
        if (!this.programs.building) return;

        this.warmup?.note(seconds, this.programs.left);
    }

    public dispose(): void {
        this.listeners.abort();
        this.gpu.dispose();
    }

    public static open(options: StageOptions): Stage | null {
        assert(options.canvas.isConnected, 'the canvas is not in the document');

        const gpu = Gpu.open(options.canvas);

        return gpu ? new Stage(gpu, options) : null;
    }

    public pause(): void {
        this.paused = true;
    }

    public point(index: number | null): void {
        assert(index === null || index >= 0, 'the stone index is negative');

        this.showing?.playback.scene.point(index);
        this.stale = true;
    }

    public resume(): void {
        if (this.paused) this.pace.rest();

        this.paused = false;
    }

    public seek(source: SceneSource, step: number, share: number): void {
        assert(typeof source.scene === 'function', 'the scene class is not a function');
        assert(step >= 0, 'the step index is negative');
        assert(share >= 0, 'the share is negative');
        assert(share <= 1, 'the share is greater than 1');

        const moment = { seconds: share * at(source.scene.seconds, step), step };

        if (this.request) {
            this.request = { moment, source };
        } else {
            this.begin(moment, true);
        }
    }

    public show(source: SceneSource, step: number): void {
        assert(typeof source.scene === 'function', 'the scene class is not a function');
        assert(step >= 0, 'the step index is negative');

        const moment = { seconds: 0, step };

        if (this.showing?.source !== source) {
            this.ask(source, moment);

            return;
        }

        const returned = this.request ? this.lifting === 0 : false;
        this.request = null;
        this.begin(moment, false);

        if (returned) this.raise();
    }
}
