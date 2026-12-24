import { mix, mix_vector, smooth } from '@/explainers/engine/easing';
import {
    add,
    at,
    normalize,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { aim, blend, rotate, tilt, turn, type Basis } from '../engine/basis';
import { Figure, type Arm, type Curl, type Held, type Stance } from '../engine/figure';
import { ARM_IDLE, read_hit, type Bell, type Music } from './music';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './trumpeter.bin?url';
import layout from './trumpeter.json';

const REST: Vector = Object.freeze([0.35, 11.9, 2.35] as const);
const REST_WAY: Vector = Object.freeze([0.30, -0.72, 0.62] as const);
const TUNE = Object.freeze([5, 1, 0, 6, 4, 2, 7, 3, 0, 5, 6, 1, 2, 4, 3, 0] as const);
const VALVES = 3;
const WAY: Vector = Object.freeze([1, 0, 0] as const);

const VALVED: readonly Curl[] = Object.freeze([
    [18, 26, 20, 0],
    [30, 42, 26, 0],
    [30, 44, 28, 0],
    [30, 42, 26, 0],
    [46, 52, 30, 0],
]);

interface Horn {
    readonly place: Vector;
    readonly turned: Basis;
}

export class Trumpeter {
    public readonly cast: Cast;
    public readonly figure: Figure;
    private horn: Horn = Object.freeze({ place: REST, turned: aim(REST_WAY, VECTOR_UP) });

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'nobody plays the trumpet');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Trumpeter> {
        assert(library !== null, 'a player comes from the library');

        return new Trumpeter(await library.load(layout, address));
    }

    public play(music: Music, valves = read_valves(music)): void {
        assert(music.beat >= 0, 'the music starts at zero');
        assert(music.energy <= 1, 'nobody plays harder than hard');
        assert(valves.length === VALVES, 'a trumpet has three valves');

        const { beat, energy, time } = music;
        const breath = Math.sin(time * 1.3);
        const sway = Math.sin(beat * Math.PI / 4) * energy;
        const lean = mix(1, -7, energy);
        const stance: Stance = {
            arms: { Left: ARM_IDLE, Right: ARM_IDLE },
            chest: [
                tilt(lean - breath * 0.5, sway * 1.2, sway * 0.8),
                tilt(lean - breath * 0.6, sway, sway * 0.6),
                tilt(mix(2, -5, energy)),
            ],
            head: [
                tilt(3),
                tilt(mix(5, 3, energy), 0, sway),
                tilt(mix(8, 4, energy) - sway * 1.2, 0, sway),
            ],
            hips: tilt(mix(0, -5, energy), sway * 1.6),
            legs: {
                Left: { ankle: [0.95, 0.92, 1.0], pole: [0.25, 0, 1], toes: 0, yaw: 14 },
                Right: { ankle: [-0.95, 0.92, -1.5], pole: [-0.3, 0, 1], toes: 0, yaw: -22 },
            },
            place: [sway * 0.12, 8.55 + breath * 0.03, 0.2],
            shoulders: { Left: tilt(0, 0, 6), Right: tilt(0, 0, -6) },
        };
        this.figure.pose(stance);
        this.pose_horn(music.energy, valves);
        this.figure.pose({
            ...stance,
            arms: { Left: this.read_casing(), Right: this.read_fingers() },
        });
        this.show(music);
    }

    public read_bell(): Bell {
        const { bell } = layout.horn;
        const { place, turned } = this.horn;
        const spot = add(place, rotate(turned, [at(bell, 0), at(bell, 1), at(bell, 2)]));
        const from = this.cast.locate(spot);

        return {
            out: subtract(this.cast.locate(add(spot, rotate(turned, WAY))), from),
            place: from,
        };
    }

    public read_sound(): Vector {
        return this.read_bell().place;
    }

    private pose_horn(energy: number, valves: readonly number[]): void {
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(valves.length === VALVES, 'a trumpet has three valves');

        const { shift, turned } = this.cast.read('Head');
        const [x = 0, y = 0, z = 0] = layout.mouth;
        const mouth = add(rotate(turned, [x, y, z]), shift);
        const raised = turn(turned, aim(normalize([0, -0.13, 1]), VECTOR_UP));
        const up = smooth(0, 1, energy);
        const held = blend(aim(REST_WAY, VECTOR_UP), raised, up);
        const place = mix_vector(REST, mouth, up);
        this.horn = { place, turned: held };
        this.cast.pin('horn', held, VECTOR_ZERO, place);

        for (const [valve, pressed] of valves.entries()) {
            const pushed = rotate(held, [0, -0.19 * pressed, 0]);
            this.cast.pin(`horn_valve_${valve}`, held, VECTOR_ZERO, add(place, pushed));
        }
    }

    private read_casing(): Arm {
        const { place, turned } = this.horn;
        const [x = 0, y = 0, z = 0] = layout.horn.casing;
        const held = this.figure.hold('Left', this.cast.read_grip('casing'), {
            inward: rotate(turned, [0.1, 0, 1]),
            place: add(place, rotate(turned, [x, y, z])),
            way: rotate(turned, [0.1, -1, 0]),
        });

        return { ...held, pole: [0.85, -0.75, 0.1] };
    }

    private read_fingers(): Arm {
        const { place, turned } = this.horn;
        const [, second = []] = layout.horn.valves;
        const [x = 0, y = 0] = second;
        const held: Held = {
            curls: VALVED,
            palm: rotate(turned, normalize([-0.267, -0.645, -0.716])),
            place: add(place, rotate(turned, [x + 0.04, y - 0.08, 0.82])),
            spread: 2,
            thumb: [34, 12],
            way: rotate(turned, normalize([0.323, 0.640, -0.697])),
        };
        const curls = held.curls.map((curl, finger) => {
            if (finger === 0) return curl;

            if (finger > VALVES) return curl;

            const valve = this.cast.read(`horn_valve_${finger - 1}`);
            const [a = 0, b = 0, c = 0] = at(layout.horn.valves, finger - 1);

            return this.figure.touch('Right', held, {
                bent: [6, 25],
                finger,
                goal: add(rotate(valve.turned, [a, b, c]), valve.shift),
                pad: 0.07,
            });
        });

        return { ...held, curls, pole: [-0.42, -1, 0] };
    }

    private show({ beat, energy, grown, light }: Music): void {
        assert(beat >= 0, 'the music starts at zero');
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(grown >= 0, 'paint grows from nothing');
        assert(light >= 0, 'nothing is darker than black');

        const loud = read_hit(beat * 2 % 1, 3) * energy;
        this.cast.level('player', { grown, light });
        this.cast.level('horn', { grown, light: light * (1.05 + loud * 0.2) });

        for (let valve = 0; valve < VALVES; valve += 1) {
            this.cast.level(`horn_valve_${valve}`, { grown, light });
        }
    }
}

function read_valve(row: number, valve: number): number {
    assert(row < 2 ** VALVES, 'three valves make eight answers');
    assert(valve < VALVES, 'a trumpet has three valves');

    return row >> valve & 1;
}

function read_valves({ beat, energy }: Music): readonly number[] {
    assert(beat >= 0, 'the music starts at zero');
    assert(energy >= 0, 'nobody plays less than nothing');

    const slot = Math.floor(beat * 2);
    const now = at(TUNE, slot % TUNE.length);
    const before = at(TUNE, (slot + TUNE.length - 1) % TUNE.length);
    const moved = smooth(0, 0.2, beat * 2 - slot);

    return Array.from({ length: VALVES }, (_, valve) => (
        mix(read_valve(before, valve), read_valve(now, valve), moved) * energy
    ));
}
