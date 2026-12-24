import { assert } from '@/utils/assert';
import { clamp, glide, mix, smooth } from './easing';
import { Soak } from './soak';
import { is_vector, QUATERNION_STILL, type Vector } from './vector';
import type { Bound } from './bounds';
import type { Uniforms } from './gpu';
import type { Barrier } from './ground';
import type { Pond } from './pond';
import type { Random } from './random';

const FLOW_SPEED = 4;
const GLIDE_SECONDS = 0.5;
const MOVE_SECONDS = 1.5;
const MOVED_MIN = 0.002;
const SETTLED_SECONDS = 9;
const SINK_CLEARANCE = 0.1;

export interface WallShape {
    readonly height: number;
    readonly hole: number;
    readonly length: number;
    readonly thick: number;
    readonly turned: boolean;
    readonly x: number;
    readonly z: number;
}

export class Wall implements Barrier {
    private clock = SETTLED_SECONDS;
    private coast = 0;
    private from: number;
    private sent = 0;
    private speed = 0;
    private to: number;

    public readonly shape: WallShape;
    public readonly soak = new Soak();

    constructor(shape: WallShape) {
        assert(Math.min(shape.height, shape.length, shape.thick) > 0, 'the wall has no size');

        this.shape = shape;
        this.from = this.depth;
        this.to = this.depth;
    }

    private get depth(): number {
        const depth = 2 * this.shape.height + SINK_CLEARANCE;
        assert(depth > SINK_CLEARANCE, 'the wall has no height');

        return depth;
    }

    public get remaining(): number {
        const remaining = Math.max(0, MOVE_SECONDS - this.clock);
        assert(Number.isFinite(remaining), 'the wall never arrives');

        return remaining;
    }

    public get sunk(): number {
        const sunk = mix(this.from, this.to, smooth(0, MOVE_SECONDS, this.clock));

        return clamp(sunk + this.coast * glide(this.sent, GLIDE_SECONDS), 0, this.depth);
    }

    public get up(): boolean {
        return this.sunk < this.depth - SINK_CLEARANCE;
    }

    public advance(elapsed: number, pond: Pond, random: Random): void {
        assert(elapsed >= 0, 'time ran backwards');
        assert(typeof random === 'function', 'the water needs a source of chance');
        assert(pond !== null, 'the wall stands in water');

        const before = this.sunk;
        this.clock += elapsed;
        this.sent += elapsed;
        this.speed = elapsed > 0 ? (this.sunk - before) / elapsed : 0;
        const moved = Math.abs(this.sunk - before);

        if (this.up) {
            this.soak.dry(elapsed);
        } else {
            this.soak.reset(true);

            return;
        }

        const { length, thick, turned, x, z } = this.shape;
        const force = Math.abs(this.speed) / FLOW_SPEED;
        pond.cues.flow('grind', force);
        pond.cues.flow('stream', force);

        const along = (random() * 2 - 1) * length;
        const aside = random() < 0.5 ? -1 : 1;

        if (moved > MOVED_MIN) {
            const [dx, dz] = turned ? [along, aside * 0.4] : [aside * 0.4, along];
            pond.ripple(x + dx, z + dz, 0.42, -Math.min(moved * 0.9, 0.05));
        } else {
            const beside = aside * (thick + 0.05);
            const [dx, dz] = turned ? [along, beside] : [beside, along];
            this.soak.drip(elapsed, [x + dx, z + dz], pond, random);
        }
    }

    public beside(spot: Vector): number {
        assert(is_vector(spot), 'a wall is some way from a spot');

        const { length, thick, turned, x, z } = this.shape;
        const [aside, along] = turned ? [spot[2] - z, spot[0] - x] : [spot[0] - x, spot[2] - z];
        const across = Math.max(Math.abs(aside) - thick, 0);
        const far = Math.hypot(across, Math.max(Math.abs(along) - length, 0));
        assert(far >= 0, 'nothing is closer to a wall than its surface');

        return far;
    }

    public distance(spot: Vector): number {
        assert(is_vector(spot), 'a wall is some way from a spot');

        const top = 2 * this.shape.height - Math.min(this.sunk, this.to);

        if (top <= 0) return Infinity;

        const far = Math.hypot(this.beside(spot), Math.max(spot[1] - top, 0));
        assert(far >= 0, 'nothing is closer to a wall than its surface');

        return far;
    }

    public move(up: boolean, delay = 0): void {
        assert(delay >= 0, 'a wall can not move before it is told to');

        const goal = up ? 0 : this.depth;

        if (this.to === goal) return;

        this.from = this.sunk;
        this.clock = this.from === goal ? SETTLED_SECONDS : -delay;
        this.coast = this.speed;
        this.sent = 0;
        this.to = goal;
    }

    public set(up: boolean): void {
        this.move(up);
        this.clock = SETTLED_SECONDS;
        this.coast = 0;
        this.speed = 0;
        this.soak.reset(!up);
    }
}

export function bound_walls(walls: readonly Wall[]): readonly Bound[] {
    assert(walls.length > 0, 'there are no walls to look for');

    return walls.flatMap(({ shape, sunk }, index) => {
        const { height, length, thick, turned, x, z } = shape;

        if (sunk >= 2 * height) return [];

        return [{
            airy: false,
            index,
            size: turned ? [length, height, thick] as const : [thick, height, length] as const,
            spot: [x, height - sunk, z] as const,
            turn: QUATERNION_STILL,
        }];
    });
}

export function describe_walls(walls: readonly Wall[]): Uniforms {
    assert(walls.length > 0, 'there are no walls to describe');

    return {
        u_wall_damps: walls.map(({ soak }) => soak.damp),
        u_wall_places: walls.flatMap(({ shape, sunk }) => [
            shape.x,
            shape.z,
            sunk,
            shape.turned ? 1 : 0,
        ]),
        u_wall_sizes: walls.flatMap(({ shape }) => [
            shape.length,
            shape.height,
            shape.thick,
            shape.hole,
        ]),
    };
}
