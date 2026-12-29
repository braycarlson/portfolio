import { assert } from '@/assert';
import { ease, mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { Saxophonist } from '../../band/saxophonist';
import { read_height, read_swell, type Part } from '../../band/score';
import { BASIS_STILL, tilt } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, mix_curls, type Arm, type Curl } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { read_noise } from '../../engine/noise';
import { follow } from '../../engine/path';
import { BEAT, PULLED_FROM, SOLOS } from './parts';
import { LETTERS, read_cue, type Cue } from './power';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const LETTERS_FROM = 0.6;
export const LETTER_GAP = 0.11;

const CABLES = Object.freeze(['wall', 'light', 'sign', 'mike'] as const);
const FLAME = read_hex('ffb45a');
const NEON = read_hex('ff3f8e');
const PALE = read_hex('fff0c8');
const PLAYER: Vector = Object.freeze([2, 0, 0] as const);
const PLAYER_TURNED = 32;
const PITCH_MIDDLE = 63;
const PITCH_WIDE = 6;
const POINTS = 140;
const PULSES = 4;
const SPARK = read_hex('cfe8ff');
const SPARKS = 22;
const STILLS = Object.freeze([9, 2.05, 6]);
const SWELL_WIDE = 0.22;
const TUNE_PACE = 0.145;

const AURAS = Object.freeze([
    Object.freeze({ from: 0, place: Object.freeze([-9.9, 16.4, -7] as const), to: 4 } as const),
    Object.freeze({ from: 4, place: Object.freeze([-11.2, 13.5, -7] as const), to: 10 } as const),
    Object.freeze({ from: 10, place: Object.freeze([-4.0, 13.5, -7] as const), to: 16 } as const),
] as const);

const OPEN: readonly Curl[] = Object.freeze([
    [4, 8, 8, 0],
    [10, 16, 10, 0],
    [12, 18, 12, 0],
    [16, 22, 14, 0],
    [20, 26, 16, 0],
]);

const ELECTRIC = create_look({
    haze_deep: read_hex('0a1f4a'),
    haze_middle: read_hex('2d86cf'),
    haze_pale: read_hex('e4f6ff'),
    lamp: [5.4, 17, -26],
    lamp_goal: [2, 9, 12],
    shade_angle: 62,
    shade_goal: [3, 9, 0],
    tones: read_tones([
        'fff0dc',
        'ffc637',
        'ff4f9a',
        'ffcfa6',
        'ff7a34',
        '58d6c4',
        'fff6cf',
        '7a5ad0',
    ]),
});

const CANDLE: Look = Object.freeze({
    ...ELECTRIC,
    haze_deep: read_hex('2b0d06'),
    haze_middle: read_hex('c4641a'),
    haze_pale: read_hex('ffdf9e'),
    lamp: Object.freeze([10.5, 9.5, -24] as const),
});

const WIDE: Shot = Object.freeze({
    angle: 23,
    eye: [2, 10.5, 50],
    goal: [4.1, 9.3, 0],
    shift: [0, 0],
} as const);

const WIDE_NARROW: Shot = Object.freeze({
    ...WIDE,
    angle: 52,
    goal: [3.4, 9.5, 0],
    shift: [0, 0.24],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 9.5, eye: [6, 13, 47], goal: [2.6, 13.2, 1], shift: [0.1, 0] },
    narrow: [
        WIDE_NARROW,
        { angle: 18, eye: [27, 9, 45], goal: [17.8, 7.6, 5], shift: [0, 0.2] },
        { ...WIDE_NARROW, angle: 43, goal: [1.0, 10, 0] },
    ],
    opening: [2.4, 5.2],
    shots: [
        WIDE,
        { angle: 9, eye: [27, 9, 45], goal: [17.9, 7.4, 5], shift: [0.26, 0] },
        { angle: 19, eye: [4, 10.5, 48], goal: [2.9, 9.9, 0], shift: [0.12, 0] },
    ],
    sway: 0.9,
} as const);

interface Bead {
    readonly apart: number;
    readonly place: Vector;
    readonly wide: number;
}

export class ZeroDependencies implements Scene {
    public readonly peak = { fixed: 0.21, pixels: 0.84 };
    public readonly start = { fixed: 0.17, pixels: 0.57 };
    public readonly stills = STILLS;
    private readonly bits: Ink;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly lines: Ink;
    private readonly saxophonist: Saxophonist;
    private readonly thief: Figure;
    private candle = 0;
    private clock = 0;
    private close = 0;
    private lens = 0;
    private past: Part = Object.freeze({ line: at(SOLOS, 0), time: 0 });
    private plug: Vector = Object.freeze([0, 0, 0] as const);
    private shown = 0;
    private step = 0;
    private tune = 0;
    private world = 0;

    private constructor(cast: Cast, saxophonist: Saxophonist, lines: Ink, bits: Ink) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(saxophonist !== null, 'the saxophonist is null');
        assert(lines !== null, 'the ink of the lines is null');
        assert(bits !== null, 'the ink of the bits is null');

        this.bits = bits;
        this.cast = cast;
        this.lines = lines;
        this.saxophonist = saxophonist;
        this.thief = new Figure(cast, 'thief_');
    }

    public static async load(library: Library): Promise<ZeroDependencies> {
        assert(library !== null, 'the library is null');

        const [cast, saxophonist] = await Promise.all([
            library.load(layout, address),
            Saxophonist.load(library),
        ]);
        const lines = library.ink('lines', { points: POINTS, strokes: 4 }, ['cable', 'tune']);
        const bits = library.ink('bits', { points: 9, strokes: 40 }, ['pulse', 'spark', 'flame']);

        return new ZeroDependencies(cast, saxophonist, lines, bits);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        if (now.step !== this.step) {
            this.past = this.read_part();
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.spent;

        const cue = read_cue(this.step, Math.max(0, this.clock - PULLED_FROM));
        this.lens = ease(this.lens, cue.lens, cue.lens > this.lens ? 14 : 7, now.spent);
        this.candle = ease(this.candle, this.step === 2 && this.clock > 0.7 ? 1 : 0, 3, now.spent);
        this.close = ease(this.close, cue.close ? 1 : 0, 4, now.spent);
        this.tune = ease(this.tune, this.step === 2 ? 1 : 0, 1.1, now.spent);
        this.play_saxophone(now);
        this.pose_plug(cue);
        this.lines.clear();
        this.bits.clear();
        this.paint_cable(cue);
        this.paint_tune(now);
        this.paint_sparks(cue);
        this.paint_flame();
        this.show(now, cue);

        return {
            casts: [this.saxophonist.cast, this.cast],
            clock: this.clock,
            front: 1,
            glows: this.read_glows(cue),
            haze: smooth(0.8, 4.2, now.started) * Math.max(0.05, this.lens, this.candle * 0.62),
            inks: [this.lines, this.bits],
            look: this.read_look(),
            passed: now.spent,
            shot: this.camera.advance({ ...now, step: cue.close ? 1 : this.step === 2 ? 2 : 0 }),
            smokes: [],
            time: this.world,
        };
    }

    private paint_cable(cue: Cue): void {
        assert(cue.pulled >= 0, 'the pulled share of the plug is negative');

        const rear = add(this.plug, [1.5, 0, 0]);
        const [, , ...rest] = layout.cables.wall;
        const points: readonly Vector[] = [
            rear,
            add(rear, [0.8, -1.5, 0.3]),
            ...rest.map(([x = 0, y = 0, z = 0]): Vector => [x, y, z]),
        ];
        const lit = Math.max(this.close, this.lens, this.candle);
        this.lines.level('cable', { even: 0.6, light: mix(0.25, 0.85, lit) });
        this.lines.lay({
            facing: [0, 0.4, 1],
            group: 0,
            seed: 0.31,
            tone: 5,
            width: 0.17,
        }, (share) => follow(points, share));

        const power = [cue.amp, cue.lens, at(cue.letters, 9), cue.mike];

        for (const [index, name] of CABLES.entries()) {
            const path = name === 'wall'
                ? points
                : layout.cables[name].map(([x = 0, y = 0, z = 0]): Vector => [x, y, z]);

            if (at(power, index) < 0.5) continue;

            for (let pulse = 0; pulse < PULSES; pulse += 1) {
                const head = (this.world * 0.34 + pulse / PULSES + index * 0.07) % 1;
                const long = name === 'mike' ? 0.16 : 0.10;

                this.bits.lay({
                    facing: [0, 0.4, 1],
                    group: 0,
                    seed: pulse * 0.21 + index * 0.13,
                    taper: [0.1, 1],
                    tone: 6,
                    width: 0.13,
                }, (share) => add(follow(path, head + share * long), [0, 0.04, 0.09]));
            }
        }

        this.bits.level('pulse', { even: 1, light: 1.7 });
    }

    private paint_flame(): void {
        if (this.candle < 0.02) return;

        const { place } = layout.spots.flame;
        const [x = 0, y = 0, z = 0] = place;
        const lean = 0.10 * Math.sin(this.world * 5.1) + 0.06 * Math.sin(this.world * 11.3);
        const high = this.candle * (0.95 + 0.12 * Math.sin(this.world * 8.7));
        this.bits.level('flame', { even: 1, light: 1.7 });

        for (const [index, wide] of [0.62, 0.40, 0.20].entries()) {
            const tall = high * (1.35 - index * 0.38);

            this.bits.lay({
                facing: [0, 0, 1],
                group: 2,
                seed: 0.4 + index * 0.2,
                taper: [1, 0.12],
                tone: at([4, 1, 6], index),
                width: wide,
            }, (share) => [
                x + lean * share ** 1.6,
                y - 0.12 + index * 0.05 + tall * share,
                z + 0.02 + index * 0.05,
            ]);
        }
    }

    private paint_sparks({ spark }: Cue): void {
        assert(spark >= 0, 'the spark level is negative');

        if (spark < 0.01) return;

        const from: Vector = add(this.read_socket(), [0.2, 0, 0.1]);
        const age = -Math.log(spark) / 3.4;
        this.bits.level('spark', { even: 1, light: 3 * Math.min(1, spark * 2.6) });

        for (let index = 0; index < SPARKS; index += 1) {
            const angle = (read_noise(index) - 0.42) * Math.PI * 1.1;
            const speed = 2.5 + read_noise(index + 40) ** 2 * 13;
            const way: Vector = [
                Math.cos(angle),
                Math.sin(angle),
                0.2 + read_noise(index + 80) * 0.6,
            ];

            if (read_noise(index + 120) * 0.75 + 0.15 < age) continue;

            this.bits.lay({
                facing: [0, 0, 1],
                group: 1,
                seed: index * 0.07,
                taper: [0.15, 1],
                tone: index % 3 === 0 ? 1 : 6,
                width: 0.055,
            }, (share) => {
                const time = Math.max(0, age - 0.055 * (1 - share));
                const drag = (1 - Math.exp(-3 * time)) / 3;

                return add(add(from, scale(way, speed * drag)), [0, -9 * time ** 2, 0]);
            });
        }
    }

    private paint_tune({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const { out, place: bell } = this.saxophonist.read_bell();
        const grown = smooth(2.6, 5.2, started);
        const long = mix(0.40, 1, this.tune) * grown;

        if (long < 0.02) return;

        const points: readonly Vector[] = [
            add(bell, scale(out, -0.6)),
            add(bell, scale(out, 1.5)),
            [8.0, 13.2, 3.2],
            [9.8, 15.0, 1.8],
            [8.4, 16.9, 0],
            [5.0, 16.5, -2],
            [0.8, 14.7, -3.6],
            [-3.8, 14.2, -5],
            [-8.6, 16.6, -5.6],
            [-14.6, 14.4, -6],
            [-22, 16.5, -6],
        ];
        const lit = Math.max(this.lens, this.tune);
        const beads = this.string_beads(points, long);
        this.lines.level('tune', { light: mix(0.2, 1.15, lit), slide: -this.world * 3 });

        for (let strand = 0; strand < 3; strand += 1) {
            this.lines.lay({
                facing: [0, 0, 1],
                group: 1,
                seed: 0.2 + strand * 0.23,
                taper: [0.55, 1],
                tone: strand === 1 ? 6 : 1,
                width: 0.46,
            }, (share) => {
                const { apart, place } = at(beads, Math.round(share * (POINTS - 1)));

                return add(place, [0, (strand - 1) * apart, (strand - 1) * 0.05]);
            }, (share) => (
                at(beads, Math.round(share * (POINTS - 1))).wide
            ));
        }
    }

    private play_saxophone({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const { cast } = this.saxophonist;
        const lit = Math.max(this.lens, this.candle * 0.8);
        cast.dye(ELECTRIC.tones);
        cast.put(PLAYER, PLAYER_TURNED);

        this.saxophonist.play({
            beat: this.world / BEAT,
            energy: 1,
            grown: smooth(1.0, 4.2, started),
            light: mix(0.12, 1, lit),
            time: this.world,
        }, this.read_part(), { look: 0, reach: this.tune });

        cast.level('horn', { light: mix(0.75, 1.1, lit) });
    }

    private pose_plug({ grasp, pulled, reach }: Cue): void {
        assert(grasp >= 0, 'the grasp is negative');
        assert(pulled >= 0, 'the pulled share of the plug is negative');
        assert(reach >= 0, 'the reach is negative');

        const { thief } = this;
        const socket = this.read_socket();
        const jerk = scale([2.1, 0.45, 0.5], pulled);
        const dropped: Vector = [1.1, -7.45, 1.4];
        this.plug = add(socket, mix_vector(dropped, jerk, Math.max(reach, 1 - pulled)));
        this.cast.move('plug', BASIS_STILL, subtract(this.plug, socket));

        const away = 1 - reach;
        const open = scale([0.5, 0.35, -0.5], 1 - grasp);
        thief.put([socket[0] + 7.9 + pulled * 1.6 + away * 10, 0, 5.8], -90);

        const held = thief.hold('Right', this.cast.read_grip('thief'), {
            inward: thief.toward([0, 0.12, 1]),
            place: thief.near(add(add(socket, jerk), add(open, [0.62 + away * 10, 0, 0]))),
            way: thief.toward([-1, 0, 0]),
        });
        const arm: Arm = {
            ...held,
            curls: mix_curls(OPEN, held.curls, grasp),
            pole: thief.toward([0.15, -1, 0.2]),
        };
        thief.pose({
            arms: { Left: arm, Right: arm },
            chest: [tilt(8), tilt(6), tilt(4)],
            head: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
            hips: tilt(4),
            legs: {
                Left: { ankle: [1, 0.9, 0], pole: [0, 0, 1], toes: 0, yaw: 0 },
                Right: { ankle: [-1, 0.9, 0], pole: [0, 0, 1], toes: 0, yaw: 0 },
            },
            place: [0, 4.9, 0],
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
    }

    private read_glows({ letters, spark }: Cue): readonly Glow[] {
        assert(letters.length === LETTERS, 'the number of letters is incorrect');
        assert(spark >= 0, 'the spark level is negative');

        const flame = add(this.cast.read_drawn('flame'), [0, 0.4, 0]);
        const flicker = 0.9 + 0.1 * Math.sin(this.world * 9.1) * Math.sin(this.world * 5.3);
        const aura = AURAS.map(({ from, place, to }): Glow => {
            const part = letters.slice(from, to);
            const lit = part.reduce((sum, letter) => sum + letter, 0) / part.length;

            return { halo: 0.5, place, size: 3.6, tint: scale(NEON, 0.035 * lit * this.shown) };
        });

        return [
            ...aura,
            {
                halo: 0.45,
                place: this.cast.read_drawn('lens'),
                size: 1.3,
                tint: scale(PALE, 0.5 * this.lens * mix(1, 0.1, this.close)),
            },
            {
                halo: 0.7,
                place: flame,
                size: 1.5,
                tint: scale(FLAME, 0.36 * this.candle * flicker),
            },
            {
                halo: 0.35,
                place: add(this.read_socket(), [0.25, 0, 0.1]),
                size: 0.75,
                tint: scale(SPARK, 1.5 * spark ** 3),
            },
        ];
    }

    private read_look(): Look {
        const { candle } = this;

        return {
            ...ELECTRIC,
            haze_deep: mix_vector(ELECTRIC.haze_deep, CANDLE.haze_deep, candle),
            haze_middle: mix_vector(ELECTRIC.haze_middle, CANDLE.haze_middle, candle),
            haze_pale: mix_vector(ELECTRIC.haze_pale, CANDLE.haze_pale, candle),
            lamp: mix_vector(ELECTRIC.lamp, CANDLE.lamp, candle),
        };
    }

    private read_part(): Part {
        return {
            line: at(SOLOS, this.step),
            time: this.step === 1 ? this.clock - PULLED_FROM : this.world,
        };
    }

    private read_socket(): Vector {
        const [x = 0, y = 0, z = 0] = layout.plug;

        return [x, y, z];
    }

    private string_beads(points: readonly Vector[], long: number): readonly Bead[] {
        assert(points.length > 2, 'the path has fewer than 3 points');
        assert(long > 0, 'the length of the line is not positive');

        const { clock, past } = this;
        const { line, time } = this.read_part();

        return Array.from({ length: POINTS }, (_, point): Bead => {
            const far = long * point / (POINTS - 1);
            const age = far / TUNE_PACE;
            const heard = age < clock
                ? { line, time: time - age }
                : { line: past.line, time: past.time - age + clock };
            const swell = heard.time < 0 ? 0 : read_swell(heard.line, heard.time, SWELL_WIDE);
            const pitch = read_height(heard.line, Math.max(0, heard.time), SWELL_WIDE);
            const high = (pitch - PITCH_MIDDLE) / PITCH_WIDE;
            const wave = Math.sin(far * 22 - this.world * 3.2);
            const opened = smooth(0, 0.16, far) * mix(0.6, 1, this.tune);

            return {
                apart: (0.14 + 0.44 * swell) * opened,
                place: add(follow(points, far), [0, (0.95 * high + 0.12 * wave) * opened, 0]),
                wide: 0.55 + 0.35 * swell,
            };
        });
    }

    private show({ started }: Now, cue: Cue): void {
        assert(started >= 0, 'the scene time is negative');
        assert(cue.letters.length === LETTERS, 'the number of letters is incorrect');

        const grown = smooth(1.0, 4.2, started);
        const lit = Math.max(this.lens, this.candle * 0.8);
        const dim = mix(0.12, 1, lit);
        const far = mix(1, 0.012, this.close);
        const beat = 0.5 + 0.5 * Math.cos(this.world / BEAT * Math.PI * 2);
        this.shown = smooth(0.6, 2.4, started);

        for (const [letter, on] of cue.letters.entries()) {
            const comes = started > LETTERS_FROM + letter * LETTER_GAP ? 1 : 0;
            const buzz = read_noise(Math.floor(this.world * 13) + letter) > 0.985 ? 0.5 : 1;
            this.cast.level(`sign_${letter}`, {
                even: 1,
                light: 0.10 + 1.7 * on * comes * buzz,
            });
        }

        this.cast.level('amp', { grown, light: dim * 0.75 * far });
        this.cast.level('grille', {
            grown,
            light: far * (0.08 + cue.amp * (0.45 + 0.35 * beat)),
        });
        this.cast.level('pilot', { even: 1, light: far * (0.15 + cue.amp * 1.8) });
        this.cast.level('lens', { even: 1, light: far * (0.10 + this.lens * 1.9) });
        this.cast.level('light', { light: dim * 0.7 * far });
        this.cast.level('rails', { light: dim * 0.6 });

        for (const name of ['thief', 'plug', 'prongs', 'socket']) {
            this.cast.level(name, { light: Math.max(this.close, mix(0.3, 1, lit)) });
        }

        for (const [index, bright] of [0.30, 0.44, 0.60].entries()) {
            this.cast.level(`wall_${index}`, { even: 0.7, light: bright * mix(0.25, 1, lit) });
        }

        for (const name of ['mike', 'mike_head', 'bottle', 'wax']) {
            this.cast.level(name, { grown, light: dim * 0.9 * far });
        }

        for (const name of ['cable_light', 'cable_sign', 'cable_mike']) {
            this.cast.level(name, { grown, light: far * mix(0.18, 0.75, lit) });
        }
    }
}
