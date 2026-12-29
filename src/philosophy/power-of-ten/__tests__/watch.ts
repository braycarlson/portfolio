import { assert } from '@/assert';
import { Camera, project } from '@/philosophy/engine/camera';
import { MEASURES } from '@/philosophy/engine/measures';
import { Playback } from '@/philosophy/engine/playback';
import {
    add,
    at,
    distance,
    is_vector,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import { find_solids, find_walls } from './solids';
import type { Layout } from '@/philosophy/engine/framing';
import type { Mover } from '@/philosophy/engine/mover';
import type { SceneSource } from '@/philosophy/engine/scene';

const CUT_MAX = 0.02;
const DEEP = -1.3;
const DEPTH_MAX = 0.06;
const FRAME = 1 / 60;
const LEFT_OUT = -8;
const OVERLAP_MAX = 0.1;
const SIGHT_PARTS = 240;
const SPEED_MAX = 25;
const STONE_DEEP = -0.3;
const SURFACE = -0.5;

export interface Visit {
    readonly from: number | null;
    readonly seconds: number;
    readonly step: number;
}

export interface Watching {
    readonly framed: boolean;
    readonly layout: Layout;
    readonly visits: readonly Visit[];
}

class Watch {
    private readonly aspect: number;
    private readonly before = new Map<Mover, Vector>();
    private readonly camera = new Camera();
    private readonly faults = new Map<string, string>();
    private readonly framed: boolean;
    private readonly inside = new Set<Mover>();
    private readonly playback: Playback;

    constructor({ scene }: SceneSource, { framed, layout }: Watching) {
        assert(scene.seconds.length > 0, 'the scene has no steps');
        assert(typeof framed === 'boolean', 'the framed flag is not a boolean');
        assert(Math.min(layout.height, layout.width) > 0, 'the page size is not positive');

        function measure(): Layout {
            return layout;
        }

        const { camera } = this;
        this.aspect = layout.width / layout.height;
        this.framed = framed;
        this.playback = new Playback({ camera, measure, scene, world: new World() });
    }

    private blame(fault: string, when: string): void {
        assert(fault.length > 0, 'the fault name is empty');
        assert(when.length > 0, 'the description of the time is empty');

        if (!this.faults.has(fault)) this.faults.set(fault, when);
    }

    private check_crowd(seen: readonly Mover[], when: string): void {
        assert(seen.every(({ size }) => size > 0), 'the size of a mover is not positive');
        assert(when.length > 0, 'the description of the time is empty');

        const above = seen.filter(({ spot }) => spot[1] > SURFACE);
        const shown = above.filter(({ spot }) => spot[0] > LEFT_OUT);

        for (const [index, mover] of shown.entries()) {
            for (const other of shown.slice(index + 1)) {
                const gap = distance(mover.spot, other.spot) - mover.size - other.size;

                if (gap < -OVERLAP_MAX) this.blame('two movers overlap', when);
            }
        }
    }

    private check_edges(seen: readonly Mover[], when: string): void {
        assert(seen.every(({ size }) => size > 0), 'the size of a mover is not positive');
        assert(when.length > 0, 'the description of the time is empty');

        const look = this.camera.look(this.aspect, 0, this.playback.world.time);

        if (project(look, MEASURES.glass_center)[0] > 1) return;

        for (const mover of seen) {
            const { size, spot } = mover;

            if (spot[1] < -0.6 * size) {
                this.inside.delete(mover);

                continue;
            }

            const [x, y] = project(look, spot);
            const [, top] = project(look, add(spot, [0, size, 0]));
            const [, bottom] = project(look, add(spot, [0, -size, 0]));
            const tall = (top - bottom) / 2;
            const wide = tall / this.aspect;
            const past = [(Math.abs(x) - 1) / wide, (Math.abs(y) - 1) / tall];
            const cut = (Math.max(...past) + 1) / 2;

            if (cut <= 0) this.inside.add(mover);
            if (cut <= CUT_MAX) continue;
            if (!this.inside.has(mover)) continue;

            this.blame('a mover is cut off by the edge of the picture', when);
        }
    }

    private check_footing(seen: readonly Mover[], when: string): void {
        assert(seen.every(({ size }) => size > 0), 'the size of a mover is not positive');
        assert(when.length > 0, 'the description of the time is empty');

        const { stones } = this.playback.world;

        for (const { ground } of seen) {
            const index = stones.find(ground);

            if (index === null) continue;
            if (index === stones.hidden) continue;

            const { center } = stones.slab(index);

            if (center[1] < STONE_DEEP) this.blame('a ball stands on a sunken stone', when);
        }
    }

    private check_pace(when: string): void {
        assert(when.length > 0, 'the description of the time is empty');

        for (const mover of this.playback.world.movers) {
            const before = this.before.get(mover);
            const gone = mover.size === 0;

            if (gone) {
                this.before.delete(mover);
                this.inside.delete(mover);
            } else {
                this.before.set(mover, mover.spot);
            }

            if (!before) continue;
            if (before[1] < DEEP) continue;

            if (gone) {
                if (!this.is_hidden(before)) this.blame('a ball vanishes', when);
            } else if (distance(before, mover.spot) > SPEED_MAX * FRAME) {
                this.blame('a ball exceeds the maximum speed', when);
            } else {
                continue;
            }
        }
    }

    private check_solids(seen: readonly Mover[], when: string): void {
        assert(seen.every(({ size }) => size > 0), 'the size of a mover is not positive');
        assert(when.length > 0, 'the description of the time is empty');

        const balls = seen.filter(({ boxy, spot }) => (boxy ? false : spot[1] > -0.95));

        if (balls.length === 0) return;

        const { scene, world } = this.playback;

        for (const solid of find_solids(world, scene.uniforms)) {
            for (const { size, spot } of balls) {
                if (solid.gap_to(spot) - size > -DEPTH_MAX) continue;

                this.blame(`a ball is inside a ${solid.name}`, when);
            }
        }
    }

    private enter(step: number, from: number | null): void {
        assert(step < this.playback.scene.steps.length, 'the step index is out of range');
        assert((from ?? 0) >= 0, 'the start time is negative');

        if (from === null) {
            this.playback.begin(step);

            return;
        }

        this.playback.seek({ seconds: from, step });
        this.playback.chase(Infinity);
        this.before.clear();
        this.inside.clear();
    }

    private is_hidden(spot: Vector): boolean {
        assert(is_vector(spot), 'the position is not a valid vector');

        const { ahead: { eye }, scene } = this.playback;
        const walls = find_walls(scene.uniforms);
        const way = scale(subtract(spot, eye), 1 / SIGHT_PARTS);

        return Array.from({ length: SIGHT_PARTS }, (_, part) => add(eye, scale(way, part)))
            .some((place) => walls.some((wall) => wall.gap_to(place) <= 0));
    }

    public visit({ from, seconds, step }: Visit, story: string): readonly string[] {
        assert((from ?? 0) >= 0, 'the start time is negative');
        assert(seconds > 0, 'the duration of the visit is not positive');
        assert(step >= 0, 'the step index is negative');
        assert(story.length > 0, 'the description of the visits is empty');

        this.enter(step, from);

        for (let clock = 0; clock < seconds; clock += FRAME) {
            this.playback.advance(FRAME);
            const seen = this.playback.world.movers.filter(({ size }) => size > 0.8);
            const when = `${story}, at ${clock.toFixed(2)} s`;
            this.check_pace(when);
            this.check_crowd(seen, when);
            this.check_footing(seen, when);
            this.check_solids(seen, when);

            if (this.framed) this.check_edges(seen, when);
        }

        return Array.from(this.faults, ([fault, first]) => `${fault}: ${first}`);
    }
}

export function find_faults(source: SceneSource, watching: Watching): readonly string[] {
    assert(source.kit !== null, 'the kit is null');
    assert(watching.visits.length > 0, 'the list of visits is empty');

    const { visits } = watching;
    const watch = new Watch(source, watching);

    const stories = visits.map(({ from, seconds, step }) => {
        const start = from === null ? '' : ` from ${from.toFixed(2)}`;

        return `${step + 1}${start} for ${seconds.toFixed(2)}`;
    });

    const found = visits.map((visit, index) => {
        return watch.visit(visit, `steps ${stories.slice(0, index + 1).join(', ')}`);
    });

    return at(found, found.length - 1);
}
