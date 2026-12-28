import { assert } from '@/assert';
import {
    bob,
    clamp,
    ease,
    mix,
    mix_vector,
    smooth,
    type Sprung,
} from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, spin, tilt, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, mix_curls, type Arm, type Curl, type Pointed } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { advance_title, read_title, TITLE_BLANK, type Title } from '../../engine/title';
import { read_machine, read_press, type Machine } from './machine';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const ARCH = 3.4;
const BEAT = 0.62;
const BUBBLES = 22;
const DISCS = Object.freeze(['', '_cracked'] as const);
const HEEL = 0.72;
const LAMP = read_hex('ff5a3c');
const SIGN_DEEP = 1.02;
const SLOPE: Vector = Object.freeze([0, 0.62, 0.78] as const);
const SPRING = 9.2;
const STILLS = Object.freeze([6, 5.4, 4.6]);
const STANDS: Vector = Object.freeze([5.85, HEEL - 0.02, 3.5] as const);
const SWING = 86.4;
const TITLE_PACE = Object.freeze({ erase: 0.7, write: 2.7 } as const);
const TURNED = -104;

const POINTING: readonly Curl[] = Object.freeze([
    [24, 20, 20, 0],
    [4, 6, 4, 0],
    [58, 70, 40, 0],
    [66, 76, 44, 0],
    [70, 78, 46, 0],
]);
const RESTING: readonly Curl[] = Object.freeze([
    [6, 10, 8, 0],
    [10, 16, 10, 0],
    [14, 20, 12, 0],
    [18, 24, 14, 0],
    [22, 28, 16, 0],
]);

const LOOK = create_look({
    haze_deep: read_hex('3a0d26'),
    haze_middle: read_hex('e08a1c'),
    haze_pale: read_hex('fff0c4'),
    lamp: [10.4, 15, -26],
    lamp_goal: [0, 8, 12],
    shade_angle: 62,
    shade_goal: [2, 7, 0],
    tones: read_tones([
        '3f8bff',
        'fff1d6',
        'ffd9b8',
        'ff5a3c',
        'ff9d5c',
        '2fe3d2',
        'ff74b4',
        'ffc53d',
    ]),
});

const NARROW: Shot = Object.freeze({
    angle: 34,
    eye: [-7, 11, 47],
    goal: [1.6, 7.6, 1.5],
    shift: [0, 0.26],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 9.5, eye: [-9, 13, 46], goal: [-0.8, 11.0, 1.5], shift: [0.26, 0] },
    narrow: [NARROW, { ...NARROW, angle: 20, goal: [0.2, 9.4, 1] }, { ...NARROW, angle: 28 }],
    opening: [2.4, 5.2],
    shots: [
        { angle: 21.5, eye: [-7, 11, 47], goal: [1.9, 7.5, 1.5], shift: [0.26, 0] },
        { angle: 9.8, eye: [-3, 16.5, 44], goal: [0.1, 10.3, 1], shift: [0.36, 0] },
        { angle: 14.5, eye: [-4, 14.5, 45], goal: [1.5, 9.8, 2], shift: [0.28, 0] },
    ],
    sway: 0.9,
} as const);

export class LogicalInterfaces implements Scene {
    public readonly peak = { fixed: 0.16, pixels: 0.71 };
    public readonly start = { fixed: 0.14, pixels: 0.51 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly ink: Ink;
    private readonly woman: Figure;
    private clock = 0;
    private flag: Sprung = { speed: 0, value: 0 };
    private groove = 0;
    private inside = 0;
    private music = 0;
    private puzzled = 0;
    private spun: readonly number[] = DISCS.map(() => 0);
    private step = 0;
    private title: Title = TITLE_BLANK;
    private world = 0;

    private constructor(cast: Cast, ink: Ink) {
        assert(cast.layout.rigs !== undefined, 'there is nobody at the jukebox');
        assert(ink !== null, 'there are no bubbles');

        this.cast = cast;
        this.ink = ink;
        this.woman = new Figure(cast);
        this.woman.put(STANDS, TURNED);
    }

    public static async load(library: Library): Promise<LogicalInterfaces> {
        assert(library !== null, 'a scene takes its props from the library');

        const cast = await library.load(layout, address);
        const ink = library.ink('logical-interfaces', { points: 14, strokes: 48 }, ['bubbles']);

        return new LogicalInterfaces(cast, ink);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'time ran backwards');
        assert(now.step < STILLS.length, 'the scene has no such step');

        if (now.step !== this.step) {
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.started > 3 ? now.spent : 0;

        const machine = read_machine(this.step, this.clock);
        this.groove = ease(this.groove, machine.playing, 2.4, now.spent);
        this.music += now.spent * this.groove;
        this.inside = ease(this.inside, this.step === 0 ? 0 : 1, 3, now.spent);
        this.puzzled = ease(this.puzzled, machine.lamp, 4, now.spent);
        this.flag = bob(this.flag, machine.lamp > 0 ? 1 : 0, 13, now.spent, 0.4);

        const wanted = now.started > 0.5 && this.step === 0;
        this.title = advance_title(this.title, TITLE_PACE, wanted, now.spent);
        this.pose_machine(machine, now.spent);
        this.pose_woman();
        this.paint();
        this.show(now, machine);

        const { key, late, lamp } = machine;
        const [x = 0, y = 0, z = 0] = at(layout.keys, key);
        const lit = late > 0 ? 1 : 0;

        return {
            casts: [this.cast],
            clock: this.clock,
            front: 1,
            glows: [
                { halo: 0.12, place: [x, y, z], size: 0.30, tint: scale(LAMP, 0.22 * lit) },
                { halo: 0.35, place: [0, 8.4, 2.9], size: 1.7, tint: scale(LAMP, 0.16 * lamp) },
            ],
            haze: smooth(1.0, 4.4, now.started) * mix(0.72, 1, this.groove),
            inks: [this.ink],
            look: LOOK,
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [],
            time: this.world,
        };
    }

    private paint(): void {
        this.ink.clear();
        this.ink.level('bubbles', { even: 1, light: 1.1 });

        const long = (SPRING - 1) + ARCH * Math.PI / 2;

        for (let index = 0; index < BUBBLES; index += 1) {
            const side = index % 2 === 0 ? 1 : -1;
            const slot = (Math.floor(index / 2) + (index * 7 % 5) * 0.11) * 2 / BUBBLES;
            const far = (this.world * 0.95 + slot * long + side * 0.4 + 1) % long;
            const size = 0.055 + (index * 3 % 4) * 0.022;
            const turned = Math.max(0, far - (SPRING - 1)) / ARCH;
            const wobble = Math.sin(this.world * 3 + index) * 0.03;
            const reach = ARCH + wobble;
            const middle: Vector = [
                side * reach * Math.cos(turned),
                far < SPRING - 1 ? far + 1 : SPRING + reach * Math.sin(turned),
                2.68,
            ];

            this.ink.lay({
                facing: [0, 0, 1],
                group: 0,
                seed: index * 0.13,
                tone: 1,
                width: size * 0.62,
            }, (share) => {
                const angle = (share * 1.06 + index * 0.3) * Math.PI * 2;

                return add(middle, [Math.cos(angle) * size, Math.sin(angle) * size, 0]);
            });
        }
    }

    private pose_machine(machine: Machine, spent: number): void {
        assert(machine.tray >= 0, 'the tray only swings outward');
        assert(spent >= 0, 'time ran backwards');

        const { changer, needle } = layout;
        const { bad, gap, good, low, sill, top } = changer;
        const post: Vector = [at(changer.post, 0), 0, at(changer.post, 2)];
        const { cracked, finder, lift, needle: over, tray } = machine;
        const picked = low + gap * (cracked ? bad : good);
        const platter = sill + (top - 0.1 - sill) * lift;
        const whirled = 300 * smooth(0.55, 0.95, lift) * spent;
        this.spun = this.spun.map((degrees, index) => (
            degrees + ((index === 1) === cracked ? whirled : 0)
        ));
        this.cast.move('platter', BASIS_STILL, [0, platter - sill, 0]);
        this.cast.move('finder', BASIS_STILL, [0, (picked - low) * finder, 0]);

        for (const [index, name] of DISCS.entries()) {
            const mine = (index === 1) === cracked;
            const height = low + gap * (index === 1 ? bad : good);
            const swung = spin([0, 1, 0], mine ? SWING * tray : 0);
            this.cast.pin(`tray${name}`, swung, post, post);

            const middle: Vector = [at(changer.stack, 0), height, at(changer.stack, 2)];
            const carried = mine ? Math.max(height, platter + 0.1) : height;
            const spot = add(rotate(swung, subtract(middle, post)), post);
            const turned = turn(swung, spin([0, 1, 0], -at(this.spun, index)));
            this.cast.pin(`disc${name}`, turned, middle, [spot[0], carried, spot[2]]);
        }

        const pivot: Vector = [at(needle.pivot, 0), at(needle.pivot, 1), at(needle.pivot, 2)];
        const raised = spin([1, 0, 0.35], -7 * (1 - machine.down));
        this.cast.pin('needle', turn(spin([0, 1, 0], 34 * (1 - over)), raised), pivot, pivot);

        for (const [name, pace] of [['motor', 260], ['pulley', 480]] as const) {
            const wheel = name === 'motor' ? [-1.9, sill + 0.46, 1.35] : [-0.55, sill + 0.3, 1.35];
            const hub: Vector = [at(wheel, 0), at(wheel, 1), at(wheel, 2)];
            this.cast.pin(name, spin([0, 0, 1], -this.world * pace), hub, hub);
        }

    }

    private pose_woman(): void {
        const { woman } = this;
        const { near } = read_press(this.step, this.clock);
        const beat = this.music / BEAT * Math.PI;
        const sway = Math.sin(beat) * this.groove;
        const dip = Math.cos(beat * 2) * this.groove;
        const breath = Math.sin(this.world * 1.3) * 0.6;
        const press = smooth(0.1, 0.9, near);
        const looks = press * 8 - this.puzzled * 15;
        const lifted = Math.max(0, sway);

        woman.pose({
            arms: { Left: this.read_pointing(press, sway), Right: this.read_leaning() },
            chest: [
                tilt(9 + breath + press * 2, sway * 2, -sway * 3.5),
                tilt(8, sway * 2, -sway * 3),
                tilt(6, 0, -sway * 2.4),
            ],
            head: [
                tilt(3),
                tilt(4 + looks * 0.4, 5),
                tilt(6 + looks + dip * 1.6, 12 - sway * 4, sway * 3.5 + this.puzzled * 13),
            ],
            hips: tilt(9, sway * 4, sway * 5),
            legs: {
                Left: {
                    ankle: [0.62, 0.70, -0.1],
                    pole: [0.15, 0, 1],
                    toes: -30,
                    yaw: 8,
                },
                Right: {
                    ankle: [-0.55, 0.78 + lifted * 0.12, -1.5],
                    pole: [0.1, 0, 1],
                    toes: -42 - lifted * 6,
                    yaw: -4,
                },
            },
            place: [sway * 0.42, 8.55 + dip * 0.05 - press * 0.28, -1.15],
            shoulders: { Left: BASIS_STILL, Right: tilt(0, 0, -7) },
        });
        this.pose_skirt(beat);
    }

    private read_leaning(): Arm {
        const { woman } = this;

        return {
            curls: RESTING,
            palm: woman.toward(normalize([-0.42, -0.9, 0.05])),
            place: woman.near([1.7, 13.28, 0.7]),
            pole: woman.toward([0.55, -0.55, -0.6]),
            spread: 5,
            thumb: [10, 14],
            way: woman.toward(normalize([-0.92, 0.36, 0.12])),
        };
    }

    private read_pointing(press: number, sway: number): Arm {
        assert(press >= 0, 'a finger is never further than away');
        assert(Number.isFinite(sway), 'she sways by a distance');

        const { puzzled, woman } = this;
        const { key, near, push } = read_press(this.step, this.clock);
        const [x = 0, y = 0, z = 0] = at(layout.keys, key);
        const lifted = 0.07 + 0.6 * (1 - near) - 0.14 * push;
        const touch = add([x, y, z], scale(SLOPE, lifted));
        const pointed: Pointed = {
            curls: mix_curls(RESTING, POINTING, press),
            palm: woman.toward(normalize([-0.15, -0.6, -0.8])),
            spread: 3,
            way: woman.toward(normalize(mix_vector(
                [-0.92, -0.22, -0.2],
                [-0.56, -0.76, 0.1],
                press,
            ))),
        };
        const idle = woman.near([
            2.9 + puzzled * 0.5,
            7.75 + sway * 0.05 + puzzled * 0.75,
            4.1 + puzzled * 0.4,
        ]);
        const pressing = woman.point('Left', pointed, 1, woman.near(touch));

        return {
            ...pointed,
            place: mix_vector(idle, pressing, press),
            pole: woman.toward([0.5, -0.7, 0.75]),
            thumb: [20, 6],
        };
    }

    private pose_skirt(beat: number): void {
        assert(Number.isFinite(beat), 'the skirt swings to a beat');

        const late = Math.sin(beat - 0.9) * this.groove;
        this.woman.drape('skirt', tilt(late * 2, late * 6));
    }

    private show({ started }: Now, machine: Machine): void {
        assert(started >= 0, 'the scene never opened');
        assert(machine.lamp >= 0, 'a lamp is never darker than off');

        const { groove, inside, world } = this;
        const front = mix(1, 0.5, inside);

        for (const [index, name] of ['band_0', 'band_1', 'band_2'].entries()) {
            const chased = 0.5 + 0.5 * Math.sin(world * 3.4 - index * 1.5);
            this.cast.level(name, {
                even: 1,
                grown: smooth(0.2 + index * 0.4, 2.4 + index * 0.4, started),
                light: front * mix(0.72, 0.75 + 0.5 * chased, groove),
            });
        }

        const thump = Math.abs(Math.sin(this.music / BEAT * Math.PI)) * groove;
        const grown = smooth(0.8, 3.2, started);
        this.cast.level('case', { grown, light: front * 0.8 });
        this.cast.level('grille', {
            grown,
            light: mix(mix(0.6, 1.1, thump), 0.13, inside),
            swing: thump * 0.3,
        });
        this.cast.level('strip', { grown, light: front });
        this.cast.level('window', { even: 1, grown, light: mix(0.9, 1, inside) });
        this.cast.level('title', read_title(this.title));
        this.cast.level('woman', { grown: smooth(1.2, 4.2, started), light: mix(1, 0.8, inside) });
        this.cast.level('sign', { even: 1, light: 1.5 * machine.lamp });
        this.cast.move('sign', BASIS_STILL, [0, SIGN_DEEP * (this.flag.value - 1), 0]);

        for (const name of ['stack', 'tray', 'works', 'finder', 'needle', 'motor', 'belt']) {
            this.cast.level(name, { grown, light: mix(0.17, 1, inside) });
        }

        const up = smooth(0.6, 1, machine.lift);
        this.cast.level('belt', { slide: world * 2.2 });
        this.cast.level('disc', { grown, light: mix(0.17 + 0.6 * up, 1.1, inside) });

        for (const name of ['disc_cracked', 'crack']) {
            this.cast.level(name, { grown, light: mix(0.17, 1.1, inside) });
        }

        for (const [index] of layout.keys.entries()) {
            const lit = index === machine.key && machine.late > 0 ? 1 : 0;
            const warn = lit * machine.lamp;
            const light = mix(0.75, 1.9, lit) * clamp(1 - warn * 0.7, 0, 1);
            const push = index === machine.key ? read_press(this.step, this.clock).push : 0;
            this.cast.level(`key_${index}`, { grown, light: light * mix(1, 0.8, inside) });
            this.cast.move(`key_${index}`, BASIS_STILL, scale(SLOPE, push * -0.14));
        }
    }
}
