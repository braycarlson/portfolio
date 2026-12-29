import { assert } from '@/assert';
import { MEASURES } from '@/philosophy/engine/measures';
import { distance, type Vector } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import type { Mover } from '@/philosophy/engine/mover';
import type { Scene, SceneSource } from '@/philosophy/engine/scene';
import type { Wake } from '@/philosophy/engine/wakes';

const FRAME = 1 / 60;
const STONE_DEEP = -0.3;
const STOP_SECONDS = 0.18;

export interface Landing {
    readonly far: number;
    readonly share: number;
}

export interface Motion {
    readonly landings: readonly Landing[];
    readonly slips: readonly string[];
    readonly stops: readonly number[];
}

interface Touch {
    readonly index: number;
    readonly landed: boolean;
    readonly since: number;
}

function flatly([x, , z]: Vector): Vector {
    assert(Number.isFinite(x + z), 'the position is not finite');

    return [x, 0, z];
}

class Recorder {
    private readonly landings: Landing[] = [];
    private readonly left = new Map<Mover, Vector>();
    private readonly scene: Scene;
    private readonly seconds: readonly number[];
    private readonly slips: string[] = [];
    private readonly stops = new Set<number>();
    private readonly touches = new Map<Mover, Touch>();
    private readonly wet = new Set<Mover>();
    private readonly world = new World();

    constructor({ scene: SceneFor }: SceneSource) {
        assert(typeof SceneFor === 'function', 'the scene class is not a function');

        this.scene = new SceneFor(this.world);
        this.seconds = SceneFor.seconds;
        this.scene.prepare();
    }

    private check_fall(mover: Mover, when: string): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(when.length > 0, 'the description of the time is empty');

        const { size, spot } = mover;

        const open = this.world.pond.wakes.some(({ center: [x, z] }) => {
            return distance([x, 0, z], flatly(spot)) < 0.5 * size;
        });

        if (size === 0) {
            this.wet.delete(mover);
        } else if (open) {
            this.wet.add(mover);
        } else if (spot[1] < -size) {
            if (!this.wet.has(mover)) this.slips.push(`a ball sinks without a wake ${when}`);
        } else {
            assert(size > 0, 'the size of the mover is not positive');
        }
    }

    private check_touch(mover: Mover, step: number, seen: boolean): void {
        assert(mover.size >= 0, 'the size of the mover is negative');
        assert(step >= 0, 'the step index is negative');
        assert(typeof seen === 'boolean', 'the seen flag is not a boolean');

        const { stones, time } = this.world;
        const index = mover.size > 0 ? stones.find(mover.ground) : null;
        const touch = this.touches.get(mover);
        const same = touch ? touch.index === index : index === null;

        if (same) return;

        if (touch) {
            const stopped = time - touch.since > STOP_SECONDS;
            this.touches.delete(mover);
            this.left.set(mover, mover.spot);

            if (stopped ? touch.landed : false) this.stops.add(step + 1);
        }

        if (index === null) return;

        this.touches.set(mover, { index, landed: seen, since: time });
        this.record_landing(mover);
    }

    private check_wake({ center: [x, z] }: Wake, when: string): void {
        assert(Number.isFinite(x + z), 'the center of the wake is not finite');
        assert(when.length > 0, 'the description of the time is empty');

        const near = this.world.movers.filter(({ size, spot }) => {
            return size > 0 ? distance([x, 0, z], flatly(spot)) < 1 : false;
        });

        const below = near.filter(({ size, spot }) => spot[1] < 1.3 * size);

        const falls = below.some(({ ground }) => {
            const index = this.world.stones.find(ground);

            return index === null ? true : this.world.stones.slab(index).center[1] < STONE_DEEP;
        });

        if (!falls) this.slips.push(`a wake starts without a falling ball ${when}`);
    }

    private record_landing(mover: Mover): void {
        assert(mover.ground !== null, 'the ground of the mover is null');

        const from = this.left.get(mover);
        const [x, z] = mover.offset;

        if (!from) return;
        if (mover.boxy) return;

        this.landings.push({
            far: distance(flatly(from), flatly(mover.spot)),
            share: Math.hypot(x.value, z.value) / MEASURES.stone_half,
        });
    }

    public play(): Motion {
        const { scene, world } = this;

        for (const [step, seconds] of this.seconds.entries()) {
            this.touches.clear();
            scene.play(step);

            for (let clock = 0; clock < seconds; clock += FRAME) {
                const seen = world.movers.filter(({ size }) => (clock > 0 ? size > 0 : false));
                const known = world.pond.wakes;
                scene.advance(world.advance(FRAME), FRAME);

                const when = `in step ${step + 1}, at ${clock.toFixed(2)} s`;
                const woken = world.pond.wakes.filter((wake) => !known.includes(wake));

                for (const wake of woken) this.check_wake(wake, when);

                for (const mover of world.movers) {
                    this.check_touch(mover, step, seen.includes(mover));
                    this.check_fall(mover, when);
                }
            }
        }

        return { landings: this.landings, slips: this.slips, stops: [...this.stops] };
    }
}

export function record_motion(source: SceneSource): Motion {
    assert(source.kit !== null, 'the kit is null');

    const motion = new Recorder(source).play();
    assert(motion.stops.every((step) => step > 0), 'a step number is not positive');

    return motion;
}
