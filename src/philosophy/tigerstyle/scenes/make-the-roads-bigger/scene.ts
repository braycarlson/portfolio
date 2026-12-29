import { assert } from '@/assert';
import { bob, ease, mix, mix_vector, smooth, type Sprung } from '@/philosophy/engine/easing';
import {
    add,
    at,
    scale,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, tilt, turn } from '../../engine/basis';
import { Camera, is_slim, type CameraPlan } from '../../engine/camera';
import { Figure, mix_arms, type Arm, type Curl } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { advance_title, read_title, TITLE_BLANK, type Title } from '../../engine/title';
import { FACING, LANES, read_spot } from './street';
import {
    advance_bus,
    CARS,
    paint_trails,
    read_away,
    read_queue,
    read_slot,
    RIDE_NONE,
    TRAILS_MOST,
    type Ride,
} from './traffic';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import bus_address from './bus.bin?url';
import bus_layout from './bus.json';
import car_address from './car.bin?url';
import car_layout from './car.json';
import street_address from './street.bin?url';
import street_layout from './street.json';

export const BEAT = 0.52;
export const HONK_EVERY = 5.2;

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const CLEAR = 2.4;
const EMBER = read_hex('ff7a3c');
const FRAME_FROM = 0.3;
const FRAME_PACE = Object.freeze({ erase: 0.45, write: 1.8 } as const);
const GLOBE = read_hex('ffb04a');
const HEADLIGHT = read_hex('ffdf9a');
const HONK_LONG = 1.9;
const HONK_NARROW: Vector = Object.freeze([-14, -1, 0] as const);
const LANE_BUS = 17.5;
const LOOP = 8.8;
const MAN = read_vector(street_layout.man);
const MAN_FACING = 172;
const QUEUE_BACK = -560;
const QUEUE_FAR = 150;
const QUEUE_GONE = 780;
const STILLS = Object.freeze([6.4, 6.5, 8.4]);
const WAIST: Vector = Object.freeze([0, 10.9, 0] as const);
const WIDE_FROM = 1.4;
const WIDE_PACE = Object.freeze({ erase: 0.45, write: 2.4 } as const);

const LAMP_GOAL_HIGH: Vector = Object.freeze([12, 14, 60] as const);
const LAMP_GOAL_LOW: Vector = Object.freeze([10, 8, 12] as const);
const LAMP_HIGH: Vector = Object.freeze([-22, 53, 8] as const);
const LAMP_LOW: Vector = Object.freeze([-15, 31, -33] as const);

const LOOK = create_look({
    haze_deep: read_hex('040a1e'),
    haze_middle: read_hex('1f4f8f'),
    haze_pale: read_hex('ffb765'),
    lamp: LAMP_LOW,
    lamp_goal: LAMP_GOAL_LOW,
    lamp_power: 0.17,
    shade_angle: 78,
    shade_goal: [0, 9, 0],
    smoke_back: read_hex('ffe6d0', 1.4),
    tones: read_tones([
        'fff3dc',
        'ffa62b',
        'ff4d3d',
        'ffcfa6',
        'ffd7a8',
        '3f8dff',
        '9db8ff',
        '05060d',
    ]),
});

const PAINTS = Object.freeze([
    Object.freeze(['2fc4ae', '1d7f8c'] as const),
    Object.freeze(['ff7a5c', 'b8402f'] as const),
    Object.freeze(['f2e6cf', 'a9a7b8'] as const),
    Object.freeze(['7f9bff', '4460d6'] as const),
    Object.freeze(['b07bff', '6f45cf'] as const),
] as const);

const CARS_DYED = Object.freeze(Array.from({ length: CARS }, (_, car) => {
    const [paint, shade] = at(PAINTS, car % PAINTS.length);

    return read_tones([
        paint,
        'e08a1e',
        'fff3dc',
        'ff4d3d',
        'ffe2a0',
        shade,
        '9db8ff',
        '05060d',
    ]);
}));

const BUS_DYED = read_tones([
    '2fc4ae',
    'ffb02e',
    'fff3dc',
    'ff5d4a',
    'ffe2a0',
    '1d7f8c',
    '9db8ff',
    '05060d',
]);

const LOW: Shot = Object.freeze({
    angle: 44,
    eye: [0, 17, 50],
    goal: [0, 14.4, 0],
    shift: [0, 0],
} as const);

const HIGH: Shot = Object.freeze({
    angle: 44,
    eye: [-4, 46, 84],
    goal: [0, 24, -10],
    shift: [0, 0],
} as const);

const LOW_NARROW: Shot = Object.freeze({ ...LOW, angle: 54, shift: [0, 0.275] } as const);

const HIGH_NARROW: Shot = Object.freeze({
    ...HIGH,
    angle: 52,
    goal: [20, 24, -10],
    shift: [0, 0.32],
} as const);

const BUS_NARROW: Shot = Object.freeze({
    ...LOW,
    angle: 54,
    goal: [-4.5, 14.4, 0],
    shift: [0, 0.2],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...LOW, angle: 26, goal: [2, 17, 0] },
    narrow: [LOW_NARROW, HIGH_NARROW, BUS_NARROW],
    opening: [2.0, 4.8],
    shots: [LOW, HIGH, LOW],
    sway: 0.9,
} as const);

const CURLS_EASY: readonly Curl[] = Object.freeze([
    [10, 16, 12, 0],
    [16, 26, 16, 0],
    [18, 30, 18, 0],
    [20, 32, 18, 0],
    [22, 34, 20, 0],
]);
const CURLS_OPEN: readonly Curl[] = Object.freeze([
    [2, 4, 4, 0],
    [2, 6, 4, 0],
    [3, 6, 4, 0],
    [4, 8, 6, 0],
    [6, 10, 6, 0],
]);

const ARM_POCKET_RIGHT: Arm = Object.freeze({
    curls: CURLS_EASY,
    palm: [0.95, 0, 0.2],
    place: [-1.95, 8.5, 0.75],
    pole: [-0.7, 0.1, -1],
    spread: 2,
    thumb: [20, -8],
    way: [0.15, -0.93, 0.32],
} as const);
const ARM_POCKET_LEFT: Arm = Object.freeze({
    ...ARM_POCKET_RIGHT,
    palm: [-0.95, 0, 0.2],
    place: [1.95, 8.5, 0.75],
    pole: [0.7, 0.1, -1],
    way: [-0.15, -0.93, 0.32],
} as const);
const ARM_WATCH: Arm = Object.freeze({
    curls: CURLS_EASY,
    palm: [0, -1, 0.1],
    place: [-0.35, 12.7, 2.7],
    pole: [1, -0.45, 0.1],
    spread: 2,
    thumb: [20, -8],
    way: [-0.98, 0.02, 0.18],
} as const);
const ARM_HAIL: Arm = Object.freeze({
    curls: CURLS_OPEN,
    palm: [0.25, 0.1, 0.96],
    place: [3.9, 18.9, 1.5],
    pole: [1, -0.3, -0.5],
    spread: 9,
    thumb: [6, -4],
    way: [0.25, 0.95, 0.1],
} as const);

export class MakeTheRoadsBigger implements Scene {
    public readonly peak = { fixed: 0.55, pixels: 0.85 };
    public readonly start = { fixed: 0.2, pixels: 0.63 };
    public readonly stills = STILLS;
    private readonly bus: Cast;
    private readonly camera = new Camera(PLAN);
    private readonly cars: readonly Cast[];
    private readonly man: Figure;
    private readonly street: Cast;
    private readonly trails: Ink;
    private came = 0;
    private cleared = 0;
    private clock = 0;
    private flow = 0;
    private flowing = 0;
    private frame: Title = TITLE_BLANK;
    private hail = 0;
    private high = 0;
    private honked = 0;
    private moved = 0;
    private passed = 0;
    private ride: Ride = RIDE_NONE;
    private step = 0;
    private swung: Sprung = Object.freeze({ speed: 0, value: 0 });
    private waited = 0;
    private watch = 0;
    private wide: Title = TITLE_BLANK;
    private world = 0;

    private constructor(street: Cast, bus: Cast, cars: readonly Cast[], trails: Ink) {
        assert(bus.layout.bones.length === 4, 'the bus does not have 4 bones');
        assert(cars.length === CARS, 'the number of cars is incorrect');
        assert(street.layout.rigs !== undefined, 'the street cast has no rigs');
        assert(trails !== null, 'the ink of the trails is null');

        this.bus = bus;
        this.cars = cars;
        this.man = new Figure(street);
        this.man.put(MAN, MAN_FACING);
        this.street = street;
        this.trails = trails;
    }

    public static async load(library: Library): Promise<MakeTheRoadsBigger> {
        assert(library !== null, 'the library is null');

        const [street, bus, ...cars] = await Promise.all([
            library.load(street_layout, street_address),
            library.load(bus_layout, bus_address),
            ...CARS_DYED.map((_, copy) => library.load(car_layout, car_address, copy)),
        ]);
        const names = Array.from({ length: LANES }, (_, lane) => `lane_${lane}`);
        const size = { columns: 3, points: 16, strokes: TRAILS_MOST };
        const trails = library.ink('trails', size, names);

        return new MakeTheRoadsBigger(street, bus, cars, trails);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { spent, started } = now;

        if (now.step !== this.step) {
            if (now.step === 0) this.halt();

            this.step = now.step;
            this.clock = 0;
        }

        this.world += spent;
        this.clock += started > 2.6 ? spent : 0;
        this.flowing = this.step === 0 ? 0 : this.flowing + spent;
        this.honked = this.step === 0 ? this.clock : this.honked;
        this.waited += this.step === 0 && started > 2.6 ? spent : 0;
        this.flow = ease(this.flow, this.step === 0 ? 0 : 1, 3, spent);
        this.passed = this.flow > 0.02 ? this.passed + spent : 0;
        this.cleared = ease(this.cleared, this.step === 2 ? 1 : 0, 4, spent);
        this.high = ease(this.high, this.step === 1 ? 1 : 0, 1.9, spent);
        this.moved = ease(this.moved, 0, 1.7, spent);
        this.ride = advance_bus(this.ride, this.step === 2 && this.flowing > CLEAR, spent);
        this.came = this.ride === RIDE_NONE ? 0 : this.came + spent;
        const built = this.step === 1 && this.clock > FRAME_FROM;
        const written = this.step === 1 && this.clock > WIDE_FROM;
        this.frame = advance_title(this.frame, FRAME_PACE, built, spent);
        this.wide = advance_title(this.wide, WIDE_PACE, written, spent);
        this.pose_cars(started);
        this.pose_bus();
        this.pose_man(spent);
        this.paint();
        this.show(started);
        this.sound('beep', 2.7, !is_slim(now.aspect));
        this.sound('honk', 1.5, true);
        this.street.move('honk', BASIS_STILL, is_slim(now.aspect) ? HONK_NARROW : VECTOR_ZERO);

        const ember = this.street.read_drawn('ember');

        return {
            casts: [this.street, this.bus, ...this.cars],
            clock: this.step === 2 ? this.came : this.clock,
            front: 1,
            glows: [
                { halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.6) },
                ...this.read_glows(started),
            ],
            haze: smooth(0.4, 3.4, started),
            inks: [this.trails],
            look: this.read_look(),
            passed: spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 0.8, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private halt(): void {
        assert(this.flowing >= 0, 'the flow time is negative');

        const along = this.moved + read_away(this.flowing, 0);
        this.moved = along < QUEUE_FAR ? along : QUEUE_BACK;
    }

    private paint(): void {
        this.trails.clear();
        assert(this.passed >= 0, 'the elapsed time is negative');

        for (let lane = 0; lane < LANES; lane += 1) {
            const since = Math.max(0, this.passed - 1.2 - lane * 0.32);
            const kept = lane === 0 ? 1 - this.cleared : 1;
            this.trails.level(`lane_${lane}`, { even: 0.25, light: 1.05 * this.flow * kept });
            paint_trails(this.trails, lane, since, this.flow * kept);
        }
    }

    private pose_bus(): void {
        const { bus, ride } = this;
        assert(Number.isFinite(ride.along), 'the position of the bus is not finite');

        const beat = this.world / BEAT * Math.PI;
        const sway = Math.sin(beat / 2) * 0.5;
        const spot = read_spot(ride.along, LANE_BUS, 0.10 * Math.sin(beat) ** 2);
        bus.put(ride === RIDE_NONE ? AWAY : spot, FACING);
        bus.dye(BUS_DYED);
        bus.move('bus', tilt(0, 0, sway * 0.4), VECTOR_ZERO);
        bus.move('odd', BASIS_STILL, [0, 0.42 * Math.abs(Math.sin(beat)), 0.2 * sway]);
        bus.move('even', BASIS_STILL, [0, 0.42 * Math.abs(Math.cos(beat)), -0.2 * sway]);
    }

    private pose_cars(started: number): void {
        assert(started >= 0, 'the scene time is negative');

        for (const [index, car] of this.cars.entries()) {
            const slot = read_slot(this.waited, index);
            const away = read_away(this.flowing, slot);
            const along = read_queue(this.waited, slot) + this.moved + away;
            const hidden = away >= QUEUE_GONE;
            const grown = smooth(0.1 + index * 0.12, 1.7 + index * 0.12, started);
            car.put(hidden ? AWAY : read_spot(along, 15), FACING);
            car.dye(at(CARS_DYED, index));
            car.move('car', BASIS_STILL, VECTOR_ZERO);
            const light = mix(0.6, 1, smooth(-420, -40, along));

            for (const group of car.layout.groups) car.level(group, { grown, light });
        }
    }

    private pose_man(spent: number): void {
        assert(spent >= 0, 'the elapsed time is negative');

        const { clock, man, step } = this;
        const time = clock % LOOP;
        const checks = step === 0 ? smooth(3.6, 4.3, time) * (1 - smooth(6.6, 7.4, time)) : 0;
        const hails = step === 2 ? smooth(0.7, 1.4, clock) * (1 - smooth(4.6, 5.4, clock)) : 0;
        this.watch = ease(this.watch, checks, 8, spent);
        this.hail = ease(this.hail, hails, 8, spent);

        const { hail, watch } = this;
        const beat = this.world / BEAT * Math.PI;
        const groove = step === 2 ? smooth(5.2, 6.4, clock) : 0;
        const dip = Math.cos(beat * 2) * groove;
        const sway = Math.sin(beat) * groove;
        const breath = Math.sin(this.world * 1.2);
        const look = mix(44, 12, watch);
        const rested = mix_arms(ARM_POCKET_LEFT, ARM_WATCH, watch);
        man.pose({
            arms: {
                Left: man.swing('Left', rested, ARM_HAIL, hail),
                Right: ARM_POCKET_RIGHT,
            },
            chest: [
                tilt(1 - breath * 0.5, look * 0.10, sway * 1.2),
                tilt(1 - breath * 0.5, look * 0.12, sway),
                tilt(watch * 4, look * 0.12),
            ],
            head: [
                tilt(3 + watch * 8, look * 0.18),
                tilt(2 + watch * 8 + dip * 2, look * 0.22, sway * 2),
                tilt(-2 + watch * 10 + dip * 3, look * 0.26, sway * 2),
            ],
            hips: tilt(0, 4, 2.4 + sway * 1.5),
            legs: {
                Left: { ankle: [1.15, 0.92, 0.5], pole: [0.35, 0, 1], toes: 0, yaw: 20 },
                Right: { ankle: [-1.0, 0.92, -0.35], pole: [-0.25, 0, 1], toes: 0, yaw: -12 },
            },
            place: [0.16 + sway * 0.14, 8.92 + dip * 0.04, 0],
            shoulders: { Left: tilt(0, 0, 14 * hail), Right: BASIS_STILL },
        });

        this.swung = bob(this.swung, sway * 3 + breath * 0.8, 7, spent, 0.3);
        const { shift, turned } = this.street.read('Hips');
        this.street.pin(
            'coat',
            turn(turned, tilt(this.swung.value * 0.4, 0, this.swung.value)),
            WAIST,
            add(rotate(turned, WAIST), shift),
        );
    }

    private read_glows(started: number): readonly Glow[] {
        assert(started >= 0, 'the scene time is negative');

        const lit = smooth(0.8, 2.6, started);
        const near = this.cars.slice(0, 2).flatMap((car): readonly Glow[] => (
            ['left', 'right'].map((name) => ({
                halo: 0.5,
                place: car.read_spot(name),
                size: 2.4,
                tint: scale(HEADLIGHT, 0.16 * lit),
            }))
        ));

        return [
            {
                halo: 0.6,
                place: this.street.read_spot('globe'),
                size: 3.6,
                tint: scale(GLOBE, 0.34 * lit),
            },
            ...near,
            {
                halo: 0.5,
                place: this.bus.read_spot('right'),
                size: 3.4,
                tint: scale(HEADLIGHT, 0.2 * lit),
            },
        ];
    }

    private read_look(): Look {
        assert(this.high >= 0, 'the camera height is negative');

        return {
            ...LOOK,
            lamp: mix_vector(LAMP_LOW, LAMP_HIGH, this.high),
            lamp_goal: mix_vector(LAMP_GOAL_LOW, LAMP_GOAL_HIGH, this.high),
        };
    }

    private show(started: number): void {
        assert(started >= 0, 'the scene time is negative');

        const { flow, passed, street } = this;
        const grown = smooth(0.4, 3.2, started);

        for (const group of ['case', 'globe', 'kerb', 'man', 'post']) {
            street.level(group, { grown, light: 1 });
        }

        street.level('kerb', { grown, light: 0.55 });
        street.level('city', { grown, light: 0.8 });
        street.level('edge_0', {
            cover: flow < 0.98 ? 1 : 0,
            gone: flow * 1.05,
            grown,
            light: 0.6,
        });
        street.level('edge_1', { grown: smooth(1.9, 3.4, passed), light: 0.7 * flow });
        street.level('frame', { ...read_title(this.frame), light: 0.75 });
        street.level('wide', read_title(this.wide));

        for (let line = 0; line < LANES - 1; line += 1) {
            const drawn = smooth(0.5 + line * 0.3, 1.8 + line * 0.3, passed);
            street.level(`dash_${line}`, {
                cover: drawn > 0 ? 1 : 0,
                grown: drawn,
                light: 0.8 * flow,
            });
        }

        for (const group of this.bus.layout.groups) {
            this.bus.level(group, { grown: 1, light: 1 });
        }
    }

    private sound(name: string, from: number, fits: boolean): void {
        assert(name.length > 0, 'the sound name is empty');
        assert(from >= 0, 'the start time is negative');
        assert(typeof fits === 'boolean', 'the fits flag is not a boolean');

        const late = this.honked % HONK_EVERY - from;
        const hushed = smooth(0, 0.6, this.flow);
        const heard = fits && late > 0 && late < HONK_LONG && hushed < 1;

        this.street.level(name, {
            cover: heard ? 1 : 0,
            gone: Math.max(hushed, smooth(HONK_LONG - 0.5, HONK_LONG, late)) * 1.05,
            grown: smooth(0, 0.4, late),
            light: 1.1,
        });
    }
}

function read_vector([x = 0, y = 0, z = 0]: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the position is not finite');

    return [x, y, z];
}
