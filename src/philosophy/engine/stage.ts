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

function find_span({ size, turn }: Mover): Pair {
    assert(size >= 0, 'the cube has no size');
    assert(turn.length === 4, 'the cube needs a quaternion');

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
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(options.canvas.isConnected, 'the canvas is not on the page');
        assert(options.sources.length > 0, 'there is nothing to show');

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
        this.room = [canvas.clientWidth, canvas.clientHeight];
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
        assert(sharp > 0, 'the screen has no pixels');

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
        assert(elapsed >= 0, 'time ran backwards');
        assert(!playback.seeking, 'the picture is on its way to another moment');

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
        assert(typeof source.scene === 'function', 'there is no scene to ask for');
        assert(moment.step >= 0, 'the steps are counted from zero');

        if (!this.request) this.drop();
        if (!this.showing) this.programs.request(source.kit);

        this.request = { moment, source };
        this.showing?.playback.stay();
        this.stale = true;
        this.options.on_played(0);
        this.options.on_wait(true);
    }

    private begin(moment: Moment, cuts: boolean): void {
        assert(this.showing !== null, 'there is no scene to begin');
        assert(moment.step >= 0, 'the steps are counted from zero');
        assert(typeof cuts === 'boolean', 'the picture cuts or goes on from what it shows');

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
        assert(typeof source.scene === 'function', 'there is no scene to change to');
        assert(moment.step >= 0, 'the steps are counted from zero');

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
        assert(playback.seeking, 'the picture is already where it should be');
        assert(!this.held, 'nothing moves before the programs are built');

        playback.chase(CHASE_MILLISECONDS);

        if (playback.seeking) return;

        this.pace.rest();
        this.stale = true;
    }

    private compose({ kit, playback }: Showing, look: Look): PictureFrame {
        assert(kit.scene.slots.length > 0, 'the scene has no program');
        assert(playback.step >= 0, 'the steps are counted from zero');
        assert(look.basis.length === 9, 'a basis has three axes');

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
        assert(showing.playback.step >= 0, 'the steps are counted from zero');
        assert(look.basis.length === 9, 'a basis has three axes');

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
        assert(this.request === null, 'the curtain is already falling');

        this.falls = this.showing ? 0 : HUSH_FRAMES;
        this.curtain.close(this.calm.matches);
    }

    private fail(error: unknown): void {
        assert(error !== undefined, 'something went wrong without a reason');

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
        assert(seen.length <= MEASURES.ball_total, 'there are too many balls');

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
        assert(scene.light >= 0, 'no less than no light arrives');
        assert(look.basis.length === 9, 'a basis has three axes');

        const { lamp, pace, pond, stones } = this.world;
        assert(pace > 0, 'time never stops');

        this.options.on_heard({
            ...pond.cues.take(),
            lamp: lamp * scene.light,
            look,
            pace,
            total: Math.max(1, stones.total),
        });
    }

    private hold(seconds: number): void {
        assert(seconds >= 0, 'time ran backwards');
        assert(this.held, 'nothing waits for the programs');

        this.warmup?.note(seconds, this.programs.left);

        if (this.waits) return;

        this.held = false;
        this.pace.rest();
        this.begin(this.moment, true);

        if (this.lifting === 0) this.raise();
    }

    private keep_pace(stall: number): void {
        assert(stall >= 0, 'time ran backwards');

        if (this.software) return;
        if (this.still) return;

        const [wide, tall] = this.room;
        this.pace.resize(Math.max(1, wide * tall) * this.sharp ** 2);
        this.pace.note(stall);
    }

    private lift(): void {
        assert(this.request === null, 'the curtain is still falling');
        assert(this.lifting >= 0, 'the curtain is already up');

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

        const observer = new ResizeObserver(() => {
            this.room = [canvas.clientWidth, canvas.clientHeight];
        });

        observer.observe(canvas);
        signal.addEventListener('abort', () => observer.disconnect());
        this.calm.addEventListener('change', () => this.restart(), { signal });
        canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), { signal });
        canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal });
    }

    private raise(): void {
        assert(this.showing !== null, 'there is no picture to show');
        assert(this.lifting === 0, 'the picture is not drawn yet');

        if (this.held) {
            this.curtain.dawn();
        } else {
            this.curtain.open(this.calm.matches);
        }
    }

    private async rate(picture: Picture, frame: PictureFrame): Promise<void> {
        assert(!this.rated, 'the picture has its price already');
        assert(this.lifting > 0, 'the pictures to try would be seen');
        assert(this.picture === picture, 'another picture is on the screen');
        assert(frame.kit.scene.slots.length > 0, 'the scene has no program');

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
        assert(!signal.aborted, 'the stage closed before it opened');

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
        assert(stall >= 0, 'time ran backwards');
        assert(even >= 0, 'even time ran backwards');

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
        assert(this.picture !== null, 'there is nothing to draw with');
        assert(showing.kit.scene.slots.length > 0, 'the scene has no program');
        assert(elapsed >= 0, 'time ran backwards');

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
        assert(Number.isFinite(event.clientX + event.clientY), 'the pointer is somewhere');

        assert(
            Number.isFinite(event.movementX + event.movementY),
            'the pointer moved by some distance',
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
        assert(seconds >= 0, 'time ran backwards');

        if (!this.handheld) return;
        if (!this.programs.building) return;

        this.warmup?.note(seconds, this.programs.left);
    }

    public dispose(): void {
        this.listeners.abort();
        this.gpu.dispose();
    }

    public static open(options: StageOptions): Stage | null {
        assert(options.canvas.isConnected, 'the canvas is not on the page');

        const gpu = Gpu.open(options.canvas);

        return gpu ? new Stage(gpu, options) : null;
    }

    public pause(): void {
        this.paused = true;
    }

    public point(index: number | null): void {
        assert(index === null || index >= 0, 'the stones are counted from zero');

        this.showing?.playback.scene.point(index);
        this.stale = true;
    }

    public resume(): void {
        if (this.paused) this.pace.rest();

        this.paused = false;
    }

    public seek(source: SceneSource, step: number, share: number): void {
        assert(typeof source.scene === 'function', 'there is no scene to look for a moment in');
        assert(step >= 0, 'the steps are counted from zero');
        assert(share >= 0, 'a moment comes after the start of its step');
        assert(share <= 1, 'a moment comes before the end of its step');

        const moment = { seconds: share * at(source.scene.seconds, step), step };

        if (this.request) {
            this.request = { moment, source };
        } else {
            this.begin(moment, true);
        }
    }

    public show(source: SceneSource, step: number): void {
        assert(typeof source.scene === 'function', 'there is no scene to show');
        assert(step >= 0, 'the steps are counted from zero');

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
