import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { aim, blend, rotate, tilt, turn, type Basis } from '../engine/basis';
import { Figure, type Arm, type Curl, type Held, type Stance } from '../engine/figure';
import { ARM_IDLE, read_hands, type Bell, type Music } from './music';
import {
    read_air,
    read_height,
    read_line,
    read_loud,
    read_ready,
    type Part,
    type Reading,
} from './score';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './trumpeter.bin?url';
import layout from './trumpeter.json';

const DROPS = Object.freeze([0b000, 0b010, 0b001, 0b011, 0b110, 0b101, 0b111] as const);
const HIGHEST = 82;
const HARMONICS = Object.freeze([58, 65, 70, 74, 77, HIGHEST] as const);
const PITCH_MIDDLE = 71;
const PITCH_WIDE = 8;
const PRESS_SECONDS = 0.05;
const RAISE_SECONDS = 0.35;
const REST: Vector = Object.freeze([0.35, 11.9, 2.35] as const);
const REST_WAY: Vector = Object.freeze([0.30, -0.72, 0.62] as const);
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
        assert(cast.layout.rigs !== undefined, 'the cast of the trumpeter has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Trumpeter> {
        assert(library !== null, 'the library is null');

        return new Trumpeter(await library.load(layout, address));
    }

    public play(music: Music, { line, time }: Part, valves?: readonly number[]): void {
        assert(music.beat >= 0, 'the beat is negative');
        assert(music.energy <= 1, 'the energy is greater than 1');
        assert(line.items.length > 0, 'the line has no items');
        assert(Number.isFinite(time), 'the time is not finite');
        assert((valves?.length ?? VALVES) === VALVES, 'the list of valves does not have 3 entries');

        const hands = read_hands(music.energy);
        const reading = read_line(line, time);
        const ready = read_ready(reading, RAISE_SECONDS) * hands;
        const air = read_air(line, time) * ready;
        const high = (read_height(line, time) - PITCH_MIDDLE) / PITCH_WIDE * ready;
        const breath = Math.sin(music.time * 1.3) * (1 - ready);
        const sway = Math.sin(music.beat * Math.PI / 4) * music.energy;
        const lean = mix(1, -5.5, ready) - 1.6 * air - 1.3 * high;
        const lifted = 2.6 * air + breath * 0.4;
        const stance: Stance = {
            arms: { Left: ARM_IDLE, Right: ARM_IDLE },
            chest: [
                tilt(lean - breath * 0.5, sway * 1.2, sway * 0.8),
                tilt(lean - breath * 0.6, sway, sway * 0.6),
                tilt(mix(2, -4, ready) - 1.4 * air),
            ],
            head: [
                tilt(3 + air),
                tilt(mix(5, 3, ready) + air - high, 0, sway),
                tilt(mix(8, 4, ready) + 1.4 * air - 2.4 * high - sway * 1.2, 0, sway),
            ],
            hips: tilt(mix(0, -5, ready), sway * 1.6),
            legs: {
                Left: { ankle: [0.95, 0.92, 1.0], pole: [0.25, 0, 1], toes: 0, yaw: 14 },
                Right: { ankle: [-0.95, 0.92, -1.5], pole: [-0.3, 0, 1], toes: 0, yaw: -22 },
            },
            place: [sway * 0.12, 8.55 + breath * 0.03 + 0.03 * air, 0.2],
            shoulders: { Left: tilt(0, 0, 6 + lifted), Right: tilt(0, 0, -6 - lifted) },
        };
        const pressed = (valves ?? read_valves(reading)).map((valve) => valve * hands);
        this.figure.pose(stance);
        this.pose_horn(ready, pressed);
        this.figure.pose({
            ...stance,
            arms: { Left: this.read_casing(), Right: this.read_fingers() },
        });
        this.show(music, read_loud(reading) * music.energy);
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

    private pose_horn(ready: number, valves: readonly number[]): void {
        assert(ready >= 0, 'the readiness of the player is negative');
        assert(valves.length === VALVES, 'the list of valves does not have 3 entries');

        const { shift, turned } = this.cast.read('Head');
        const [x = 0, y = 0, z = 0] = layout.mouth;
        const mouth = add(rotate(turned, [x, y, z]), shift);
        const raised = turn(turned, aim(normalize([0, -0.13, 1]), VECTOR_UP));
        const up = smooth(0, 1, ready);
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

    private show({ grown, light }: Music, loud: number): void {
        assert(grown >= 0, 'the growth is negative');
        assert(light >= 0, 'the light level is negative');
        assert(loud >= 0, 'the loudness is negative');

        this.cast.level('player', { grown, light });
        this.cast.level('horn', { grown, light: light * (1.02 + loud * 0.3) });

        for (let valve = 0; valve < VALVES; valve += 1) {
            this.cast.level(`horn_valve_${valve}`, { grown, light });
        }
    }
}

function find_valves(pitch: number): readonly number[] {
    assert(Number.isInteger(pitch), 'the pitch is not an integer');

    const open = HARMONICS.find((harmonic) => harmonic >= pitch);
    assert(open !== undefined, 'there is no harmonic at or above the pitch');

    const row = at(DROPS, open - pitch);

    return Array.from({ length: VALVES }, (_, valve) => row >> valve & 1);
}

function read_valves({ last, next, soon }: Reading): readonly number[] {
    assert(last.pitch <= HIGHEST, 'the last pitch is above the range of the trumpet');
    assert(next.pitch <= HIGHEST, 'the next pitch is above the range of the trumpet');
    assert(soon >= 0, 'the time until the next note is negative');

    const to = find_valves(next.pitch);
    const moved = smooth(-PRESS_SECONDS, 0, -soon);

    return find_valves(last.pitch).map((from, valve) => mix(from, at(to, valve), moved));
}
