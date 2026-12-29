import { assert } from '@/assert';
import { MEASURES } from './measures';
import { at, type Vector } from './vector';
import type { Bound } from './bounds';
import type { CloseUp, Framing } from './framing';
import type { Uniforms } from './gpu';
import type { Kit } from './kit';
import type { World } from './world';

export interface Anchor {
    readonly edge: Vector;
    readonly middle: Vector;
}

export interface SceneClass {
    readonly seconds: readonly number[];

    new (world: World): Scene;
}

export interface SceneSource {
    readonly kit: Kit;
    readonly scene: SceneClass;
}

export interface Step {
    readonly play: () => void;
    readonly still: () => void;
}

export function create_step(play: () => void, still: () => void): Step {
    assert(play !== still, 'the play and still callbacks are the same function');

    return { play, still };
}

export abstract class Scene {
    protected step = 0;
    protected readonly world: World;

    public abstract readonly steps: readonly Step[];

    constructor(world: World) {
        assert(world.balls.length > 0, 'the world has no balls');

        this.world = world;
    }

    public get active(): number | null {
        return null;
    }

    public get anchors(): readonly Anchor[] {
        return [];
    }

    public get bounds(): readonly Bound[] {
        return [];
    }

    public get close_up(): CloseUp | null {
        return null;
    }

    public get focus(): Vector {
        return MEASURES.glass_center;
    }

    public abstract get framing(): Framing;

    public get light(): number {
        return 1;
    }

    public get over(): boolean {
        return this.world.leaving === 0;
    }

    public get sparks(): Uniforms | null {
        return null;
    }

    public get uniforms(): Uniforms {
        return {};
    }

    public advance(paced: number, elapsed: number): void {
        assert(paced >= 0, 'the paced time is negative');
        assert(elapsed >= 0, 'the elapsed time is negative');
    }

    public play(step: number): void {
        assert(step < this.steps.length, 'the step index is out of range');

        this.step = step;
        at(this.steps, step).play();
    }

    public point(index: number | null): void {
        assert(index === null || index >= 0, 'the stone index is negative');
    }

    public prepare(): void {
        this.world.glows_from = 0;
    }

    public still(step: number): void {
        assert(step < this.steps.length, 'the step index is out of range');

        this.step = step;
        this.world.reset();
        this.prepare();
        at(this.steps, step).still();
    }
}
