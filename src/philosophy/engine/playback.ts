import { assert } from '@/assert';
import { Camera, look_through, type Look } from './camera';
import { clamp, mix_vector } from './easing';
import {
    find_view,
    move_closer,
    type CloseUp,
    type Framing,
    type Layout,
    type Lens,
    type View,
} from './framing';
import { at, type Vector } from './vector';
import type { Scene, SceneClass } from './scene';
import type { Viewer, World } from './world';

const CLOSE_RATE = 2.8;
const FOCUS_RATE = 2.5;
const FRAME_SECONDS = 1 / 60;
const FRAMES_MAX = 4096;
const LATE_SECONDS_MAX = 10;
const STILL_SECONDS = 0.5;
const WIDE_RATE = 2.2;

interface Aims {
    readonly layout: Layout;
    readonly views: Map<Framing, View>;
}

interface Close {
    readonly lens: Lens;
    readonly view: View;
    readonly wanted: CloseUp;
}

export interface Moment {
    readonly seconds: number;
    readonly step: number;
}

export interface PlaybackOptions {
    readonly camera: Camera;
    readonly measure: () => Layout;
    readonly scene: SceneClass;
    readonly world: World;
}

export class Playback implements Viewer {
    private aims: Aims | null = null;
    private begun = false;
    private readonly camera: Camera;
    private clock = 0;
    private close: Close | null = null;
    private readonly measure: () => Layout;
    private readonly scene_class: SceneClass;
    private size = '';
    private sought: Moment | null = null;

    public focus: Vector;
    public scene: Scene;
    public step = 0;
    public readonly world: World;

    constructor({ camera, measure, scene, world }: PlaybackOptions) {
        assert(camera instanceof Camera, 'a scene is seen through a camera');
        assert(typeof measure === 'function', 'the page can not be measured');
        assert(scene.seconds.length > 0, 'the scene has no steps');
        assert(world.balls.length > 0, 'a scene needs a world with balls in it');

        this.camera = camera;
        this.measure = measure;
        this.scene_class = scene;
        this.world = world;
        this.world.viewer = this;
        this.scene = this.load();
        this.focus = this.scene.focus;
        this.settle();
    }

    private get step_seconds(): number {
        return at(this.scene_class.seconds, this.step);
    }

    private aim(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        const { height, width } = this.measure();

        if (this.size === `${width} ${height}`) {
            const rate = this.scene.close_up ? CLOSE_RATE : WIDE_RATE;
            this.camera.advance(this.find_goal(), rate, elapsed);
        } else {
            this.settle();
        }
    }

    private enter(step: number): void {
        assert(step < this.scene.steps.length, 'the scene has no such step');

        this.begun = true;
        this.clock = 0;
        this.step = step;
        this.scene.play(step);
    }

    private find_close(view: View, wanted: CloseUp): Lens {
        assert(view.lens.distance > 0, 'the camera stands back from what it looks at');
        assert(wanted.zoom_max >= 1, 'a close up is never further away');

        if (this.close?.view !== view) this.close = null;
        if (this.close?.wanted !== wanted) this.close = null;

        const { height, width } = this.measure();
        this.close ??= { lens: move_closer(view, wanted, width / height), view, wanted };

        return this.close.lens;
    }

    private find_goal(): Lens {
        const { close_up, framing } = this.scene;
        const layout = this.measure();
        assert(Math.min(layout.width, layout.height) > 0, 'the page has no size');

        if (this.aims?.layout !== layout) this.aims = { layout, views: new Map() };

        const { views } = this.aims;
        const view = views.get(framing) ?? find_view(framing, layout);
        views.set(framing, view);

        return close_up ? this.find_close(view, close_up) : view.lens;
    }

    private leads_to({ seconds, step }: Moment): boolean {
        assert(seconds >= 0, 'a moment comes after the start of its step');
        assert(step >= 0, 'the steps are counted from zero');

        if (!this.begun) return false;

        return this.step === step ? this.clock <= seconds : this.step === step - 1;
    }

    private load(): Scene {
        this.world.reset();
        const scene = new this.scene_class(this.world);
        assert(scene.steps.length === this.scene_class.seconds.length, 'a step has no length');
        scene.prepare();

        return scene;
    }

    private rewind(step: number): void {
        assert(step >= 0, 'the steps are counted from zero');

        this.scene = this.load();
        this.focus = this.scene.focus;
        this.settle();
        this.enter(step);
    }

    public get ahead(): Look {
        const { height, width } = this.measure();

        return look_through(this.find_goal(), width / height);
    }

    public get look(): Look {
        const { height, width } = this.measure();

        return this.camera.look(width / height, this.world.shake, this.world.time);
    }

    public get moved(): boolean {
        return this.aims?.layout !== this.measure();
    }

    public get over(): boolean {
        const late = this.clock - this.step_seconds;
        assert(Number.isFinite(late), 'a step takes some time');

        if (late < 0) return false;

        return late < LATE_SECONDS_MAX ? this.scene.over : true;
    }

    public get seeking(): boolean {
        return this.sought !== null;
    }

    public get share(): number {
        const share = clamp(this.clock / this.step_seconds, 0, 1);
        assert(share >= 0, 'a step can not be played less than not at all');

        return share;
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        const paced = this.world.advance(elapsed);
        this.scene.advance(paced, elapsed);
        this.clock += elapsed;
        const nearer = 1 - Math.exp(-FOCUS_RATE * elapsed);
        this.focus = mix_vector(this.focus, this.scene.focus, nearer);
        this.aim(elapsed);
    }

    public begin(step: number): void {
        assert(step < this.scene.steps.length, 'the scene has no such step');

        this.sought = null;
        this.enter(step);
    }

    public chase(budget: number): void {
        assert(budget > 0, 'a chase takes time');

        const { sought } = this;

        if (!sought) return;

        const late = performance.now() + budget;

        if (!this.leads_to(sought)) this.rewind(Math.max(0, sought.step - 1));

        for (let guard = 0; guard < FRAMES_MAX; guard += 1) {
            const there = this.step === sought.step;
            const left = (there ? sought.seconds : this.step_seconds) - this.clock;
            const early = there ? left > 0 : !this.over;

            if (early) {
                this.advance(left > 0 ? Math.min(left, FRAME_SECONDS) : FRAME_SECONDS);
            } else if (there) {
                this.sought = null;
                this.world.pond.cues.clear();

                return;
            } else {
                this.enter(this.step + 1);
            }

            if (performance.now() >= late) return;
        }
    }

    public seek({ seconds, step }: Moment): void {
        assert(step < this.scene.steps.length, 'the scene has no such step');
        assert(seconds >= 0, 'a moment comes after the start of its step');

        this.sought = { seconds, step };
    }

    public settle(): void {
        const { height, width } = this.measure();
        assert(Math.min(height, width) > 0, 'the page has no size');

        this.camera.snap(this.find_goal());
        this.size = `${width} ${height}`;
    }

    public stay(): void {
        this.sought = null;
    }

    public still(step: number): void {
        assert(step < this.scene.steps.length, 'the scene has no such step');

        this.begun = false;
        this.sought = null;
        this.step = step;
        this.clock = this.step_seconds;
        this.scene.still(step);
        this.world.pond.advance(STILL_SECONDS);
        this.world.pond.cues.clear();
        this.focus = this.scene.focus;
        this.settle();
    }
}
