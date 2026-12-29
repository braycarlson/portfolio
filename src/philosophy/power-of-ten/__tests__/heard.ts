import { assert } from '@/assert';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import type { Cue, CueKind } from '@/philosophy/engine/cues';
import type { Mover } from '@/philosophy/engine/mover';
import type { Scene, SceneSource } from '@/philosophy/engine/scene';

const APART = 0.8;
const APART_SECONDS = 0.05;
const FALL_LEAST = 0.2;
const FRAME = 1 / 60;
const JOLT = 0.3;
const LOUD = 0.75;
const SEEN_LEAST = 0.3;
const SETTLE_SECONDS = 0.15;
const SPEED_LEAST = 1.5;

const LANDINGS: readonly CueKind[] = Object.freeze(['bowl', 'cube', 'deck', 'stone']);

const TOUCHES: readonly CueKind[] = Object.freeze([
    ...LANDINGS,
    'ball',
    'jam',
    'mirror',
    'plunge',
    'rise',
    'shatter',
    'snap',
]);

export interface Moment {
    readonly spot: Vector;
    readonly time: number;
}

export interface Sound extends Moment {
    readonly force: number;
    readonly kind: CueKind;
    readonly stone: number | null;
}

export interface Heard {
    readonly causeless: readonly string[];
    readonly silent: readonly string[];
    readonly sounds: readonly Sound[];
}

interface Flight {
    readonly hit: number;
    readonly speed: number;
    readonly spot: Vector;
    readonly top: number;
}

function describe_moment({ spot, time }: Moment, step: number): string {
    assert(is_vector(spot), 'the position is not a valid vector');
    assert(step >= 0, 'the step index is negative');
    assert(time >= 0, 'the time is negative');

    const place = spot.map((value) => value.toFixed(1)).join(' ');

    return `step ${step + 1}, at ${time.toFixed(2)} s, near ${place}`;
}

function is_near(first: Moment, second: Moment): boolean {
    assert(first.time >= 0, 'the time of the first moment is negative');
    assert(second.time >= 0, 'the time of the second moment is negative');

    const [x, , z] = first.spot;
    const [other_x, , other_z] = second.spot;
    const near = Math.hypot(x - other_x, z - other_z) < APART;

    return near ? Math.abs(first.time - second.time) < APART_SECONDS : false;
}

class Observer {
    private clock = 0;
    private readonly flights = new Map<Mover, Flight>();
    private readonly scene: Scene;
    private readonly world = new World();

    constructor({ scene: SceneFor }: SceneSource) {
        assert(typeof SceneFor === 'function', 'the scene class is not a function');

        this.scene = new SceneFor(this.world);
        this.scene.prepare();
        this.world.pond.cues.take();
    }

    private hear({ force, kind, late, spot, stone }: Cue): Sound {
        assert(force >= 0, 'the force is negative');
        assert(is_vector(spot), 'the position is not a valid vector');
        assert(kind.length > 0, 'the sound kind is empty');
        assert(late >= 0, 'the delay is negative');
        assert((stone ?? 0) >= 0, 'the stone index is negative');

        return { force, kind, spot, stone, time: Math.max(0, this.clock - late) };
    }

    private see(mover: Mover): readonly Moment[] {
        assert(mover.size >= 0, 'the size of the mover is negative');

        const { clock } = this;
        const { size, spot } = mover;
        const last = this.flights.get(mover) ?? { hit: -1, speed: 0, spot, top: spot[1] };
        const gone = size < SEEN_LEAST;
        const place = gone ? last.spot : spot;
        const height = place[1];
        const speed = (height - last.spot[1]) / FRAME;
        const top = Math.max(height, last.top);
        const jolted = speed - last.speed > JOLT;
        const fell = top - height > FALL_LEAST ? last.speed < -SPEED_LEAST : false;
        const settled = clock - last.hit > SETTLE_SECONDS;
        const landed = [jolted, fell, settled, height > 0].every(Boolean);
        const hit = landed ? clock : last.hit;

        if (gone) {
            this.flights.delete(mover);
        } else {
            this.flights.set(mover, { hit, speed, spot, top: jolted ? height : top });
        }

        return landed ? [{ spot: place, time: clock }] : [];
    }

    public watch(step: number, seconds: number): Heard {
        assert(step >= 0, 'the step index is negative');
        assert(seconds > 0, 'the duration of the step is not positive');

        const { scene, world } = this;
        const hits: Moment[] = [];
        const sounds: Sound[] = [];
        scene.play(step);

        for (const end = this.clock + seconds; this.clock < end; this.clock += FRAME) {
            scene.advance(world.advance(FRAME), FRAME);
            sounds.push(...world.pond.cues.take().cues.map((cue) => this.hear(cue)));
            hits.push(...world.movers.flatMap((mover) => this.see(mover)));
        }

        const touches = sounds.filter(({ kind }) => TOUCHES.includes(kind));

        const landings = sounds.filter(({ force, kind }) => {
            return LANDINGS.includes(kind) ? force > LOUD : false;
        });

        const silent = hits.filter((hit) => !touches.some((touch) => is_near(hit, touch)));
        const causeless = landings.filter((sound) => !hits.some((hit) => is_near(hit, sound)));

        return {
            causeless: causeless.map((sound) => describe_moment(sound, step)),
            silent: silent.map((hit) => describe_moment(hit, step)),
            sounds,
        };
    }
}

export function listen_to(source: SceneSource): Heard {
    assert(source.kit !== null, 'the kit is null');

    const observer = new Observer(source);
    const steps = source.scene.seconds.map((seconds, step) => observer.watch(step, seconds));
    assert(steps.length > 0, 'the scene has no steps');

    return {
        causeless: steps.flatMap(({ causeless }) => causeless),
        silent: steps.flatMap(({ silent }) => silent),
        sounds: steps.flatMap(({ sounds }) => sounds),
    };
}

export function read_row({ sounds }: Heard): readonly number[] {
    assert(sounds.length > 0, 'the list of sounds is empty');

    const first = sounds.findIndex(({ kind }) => kind === 'bowl');
    const row = sounds.slice(0, first).filter(({ force, stone }) => stone !== null && force > LOUD);
    assert(first >= 0, 'the list of sounds has no bowl sound');

    return row.map((_, index) => at(row, index).stone ?? -1);
}
