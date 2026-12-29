import { assert } from '@/assert';
import { clamp, ease, mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { Cat } from '../../band/cat';
import { BEAT, read_late, read_struck, TUNES } from '../../band/groove';
import { read_hit } from '../../band/music';
import { BASIS_STILL } from '../../engine/basis';
import { Camera, is_slim, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { Company } from './company';
import { Confetti } from './confetti';
import { LAMPS, Sign, type Lamp, type Shine } from './sign';
import { Stage } from './stage';
import { Tune } from './tune';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import cast_address from './cast.bin?url';
import cast_layout from './cast.json';

export const BOWS_FROM = 1.9;
export const FALLS_FROM = 1.7;
export const SLAM = 0.17;
export const SLAM_FROM = 0.12;

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const CREAM = 0;
const GOLD = 7;
const HORNS = Object.freeze([3, 4] as const);
const SCRIPT_NARROW: Vector = Object.freeze([9.5, -2.2, 0] as const);
const SEAT: Vector = Object.freeze([4.6, 0, 11.5] as const);
const STILLS = Object.freeze([6, 8.4, 3.4]);
const TUNE = at(TUNES, 2);

const VOICES = Object.freeze([
    TUNE.kick,
    [...read_struck(TUNE, 'snare'), ...read_struck(TUNE, 'tom'), ...read_struck(TUNE, 'floor')],
    [...read_struck(TUNE, 'ride'), ...read_struck(TUNE, 'crash')],
    TUNE.hats,
] as const);

const LOOK: Look = create_look({
    haze_deep: read_hex('0a0b14'),
    haze_middle: read_hex('4a5470'),
    haze_pale: read_hex('dfe6f6'),
    lamp: [13, 25, -27],
    lamp_goal: [7, 8, 12],
    shade_angle: 70,
    shade_goal: [9, 12, 0],
    tones: read_tones([
        'fff0d0',
        'ff4f3a',
        'ff9440',
        '3fe0d0',
        'ff5fa8',
        '7a5cff',
        '05060c',
        'ffc53d',
    ]),
});

interface Haze {
    readonly deep: Vector;
    readonly middle: Vector;
    readonly pale: Vector;
}

const HAZES: readonly Haze[] = Object.freeze([
    { deep: read_hex('2a0a34'), middle: read_hex('c23a8e'), pale: read_hex('ffd9b8') },
    { deep: read_hex('0a1f4a'), middle: read_hex('2d7fd6'), pale: read_hex('e4f6ff') },
    { deep: read_hex('3d1408'), middle: read_hex('d8642c'), pale: read_hex('ffe9c4') },
    { deep: read_hex('062c2c'), middle: read_hex('21a493'), pale: read_hex('fff3cf') },
    { deep: read_hex('1c0f52'), middle: read_hex('7f5cf0'), pale: read_hex('ffd8e6') },
]);

const BEAT_SHOT: Shot = Object.freeze({
    angle: 35,
    eye: [5, 9, 56],
    goal: [5.2, 15.5, 0],
    shift: [0, 0],
} as const);

const BAND_SHOT: Shot = Object.freeze({
    angle: 38.6,
    eye: [3, 9, 56],
    goal: [4.3, 15, 0],
    shift: [0, 0],
} as const);

const SHOW_SHOT: Shot = Object.freeze({
    angle: 39.4,
    eye: [7, 7.4, 57],
    goal: [3.2, 16.2, 0],
    shift: [0, 0],
} as const);

const TALL: Shot = Object.freeze({
    angle: 50,
    eye: [4, 9, 56],
    goal: [11, 15, 0],
    shift: [0, 0.2],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...BEAT_SHOT, angle: 17, goal: [15, 10, 0] },
    narrow: [
        TALL,
        { ...TALL, angle: 57.6, goal: [14.3, 14, 0] },
        { ...TALL, angle: 58, goal: [12.4, 13.6, 0], shift: [0, 0.23] },
    ],
    opening: [1.6, 4.6],
    shots: [BEAT_SHOT, BAND_SHOT, SHOW_SHOT],
    sway: 0.8,
} as const);

export class BiodigitalJazz implements Scene {
    public readonly peak = { fixed: 0.33, pixels: 0.82 };
    public readonly start = { fixed: 0.29, pixels: 0.7 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly cat: Cat;
    private readonly company: Company;
    private readonly confetti: Confetti;
    private readonly sign: Sign;
    private readonly stage: Stage;
    private readonly tune: Tune;
    private bows: boolean | null = null;
    private color = 0;
    private dark = 0;
    private shown = 0;
    private world = 0;

    private constructor(library: Library, cast: Cast, stage: Stage, company: Company) {
        assert(library !== null, 'the library is null');
        assert(cast.layout.groups.length > 1, 'the cast has fewer than 2 groups');
        assert(stage.players.length > 0, 'the stage has no players');
        assert(company.casts.length > 0, 'the company has no casts');

        this.cast = cast;
        this.cat = new Cat(cast, library.ink('tail', { points: 28, strokes: 2 }, ['tail']));
        this.company = company;
        this.confetti = new Confetti(library);
        this.sign = new Sign(library);
        this.stage = stage;
        this.tune = new Tune(library);
    }

    public static async load(library: Library): Promise<BiodigitalJazz> {
        assert(library !== null, 'the library is null');

        const [cast, stage] = await Promise.all([
            library.load(cast_layout, cast_address),
            Stage.load(library),
        ]);

        return new BiodigitalJazz(library, cast, stage, await Company.load(library, stage));
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { cast, company, confetti, sign, stage, tune } = this;
        const bows = this.cue(now);
        const lit = 1 - this.dark;
        this.world += now.spent;
        this.color = ease(this.color, now.step === 0 ? 0 : 1, 1.6, now.spent);
        cast.put(VECTOR_ZERO, 0);

        if (bows) this.bow(now.spent, lit);
        else this.perform(now, lit);

        sign.show(LAMPS.map((lamp) => this.read_shine(lamp, bows, lit)));
        this.light(now, lit);

        return {
            casts: [cast, ...(bows ? company.casts : stage.casts)],
            clock: this.read_clock(now, bows),
            front: lit,
            glows: [],
            haze: smooth(0.2, 2.4, now.started) * lit * (bows ? smooth(0.55, 1.7, this.shown) : 1),
            inks: [sign.ink, ...(bows ? [...this.cat.inks, confetti.ink] : [tune.ink])],
            look: this.read_look(bows),
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [],
            time: this.world,
        };
    }

    private bow(spent: number, lit: number): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(lit >= 0, 'the light level is negative');

        const { cat, company, confetti, stage } = this;
        const revealed = smooth(1.1, 2, this.shown);
        this.shown += spent;
        stage.dress();
        company.bow(this.shown - BOWS_FROM, lit);
        confetti.fall(this.shown - FALLS_FROM, lit * 1.15);
        cat.sit(SEAT, [SEAT[0] + 9 * Math.sin(this.shown * 0.7), 5, 40], spent);
        cat.blink(this.shown);
        cat.swing(this.shown, { curled: 0, hangs: 0, light: lit * revealed });
        this.cast.level('cat', { light: lit * revealed });
        this.cast.level('eyes', { light: lit * 1.6 });
        this.cast.level('pupils', { light: lit });
    }

    private cue({ step }: Now): boolean {
        assert(step >= 0, 'the step index is negative');
        assert(this.dark >= 0, 'the darkness is negative');

        const goal = step === 2;

        if (this.bows === null) {
            this.bows = goal;
            this.dark = goal ? 1 : 0;
        }

        if (this.bows !== goal) {
            if (this.dark >= 1) {
                this.bows = goal;
                this.shown = 0;

                if (!goal) this.stage.clear();
            }
        }

        return this.bows;
    }

    private light({ aspect, spent, started, step }: Now, lit: number): void {
        assert(aspect > 0, 'the aspect ratio is not positive');
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');
        assert(lit >= 0, 'the light level is negative');

        const { cast, color, world } = this;
        const goes = this.bows !== (step === 2);
        this.dark = clamp(this.dark + (goes ? spent / 0.3 : -spent / 0.12), 0, 1);

        const written = smooth(1.2, 3.2, started);
        const loud = this.bows ? 0.2 : read_hit(world / BEAT % 1, 3) * 0.3;
        const shines = mix(0.35, 0.85 + loud, color) * lit;
        cast.move('riser', BASIS_STILL, this.bows ? AWAY : VECTOR_ZERO);
        cast.move('script', BASIS_STILL, is_slim(aspect) ? SCRIPT_NARROW : VECTOR_ZERO);
        cast.level('frame', { light: shines });
        cast.level('sockets', { light: 0.3 * lit });
        cast.level('ropes', { light: 0.16 * lit });
        cast.level('riser', { light: mix(0.1, 1, color) * lit });
        cast.level('neon', { grown: written, light: mix(1, 1.4, color) * lit });
        cast.level('core', { grown: written, light: 1.3 * lit });
    }

    private perform(now: Now, lit: number): void {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(lit >= 0, 'the light level is negative');

        const { stage, tune } = this;
        stage.advance(now);
        stage.play(this.world, lit);
        tune.flow(this.world, lit, HORNS.map((horn) => stage.read_sounding(horn)));
        this.cat.sit(AWAY, add(AWAY, [0, 0, 9]), now.spent);
    }

    private read_clock({ since, step }: Now, bows: boolean): number {
        assert(since >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');
        assert(typeof bows === 'boolean', 'the bows flag is not a boolean');

        if (bows) return step === 2 ? this.shown : 0;

        return step === 2 ? 0 : since;
    }

    private read_look(bows: boolean): Look {
        assert(typeof bows === 'boolean', 'the bows flag is not a boolean');
        assert(this.color >= 0, 'the color level is negative');

        const bar = this.world / 4;
        const from = at(HAZES, Math.floor(bar) % HAZES.length);
        const to = at(HAZES, (Math.floor(bar) + 1) % HAZES.length);
        const share = smooth(0.6, 1, bar % 1);

        return {
            ...LOOK,
            haze_deep: mix_vector(
                LOOK.haze_deep,
                mix_vector(from.deep, to.deep, share),
                this.color,
            ),
            haze_middle: mix_vector(
                LOOK.haze_middle,
                mix_vector(from.middle, to.middle, share),
                this.color,
            ),
            haze_pale: mix_vector(
                LOOK.haze_pale,
                mix_vector(from.pale, to.pale, share),
                this.color,
            ),
            lamp: bows ? add(LOOK.lamp, [0, -8, 0]) : LOOK.lamp,
            lamp_power: bows ? 0.2 : LOOK.lamp_power,
        };
    }

    private read_shine({ letter, place, share }: Lamp, bows: boolean, lit: number): Shine {
        assert(letter < VOICES.length, 'the letter index is out of range');
        assert(place.length === 3, 'the lamp position does not have 3 coordinates');
        assert(share >= 0, 'the share is negative');
        assert(typeof bows === 'boolean', 'the bows flag is not a boolean');
        assert(lit >= 0, 'the light level is negative');

        if (bows) {
            const slammed = smooth(0, 0.05, this.shown - SLAM_FROM - letter * SLAM);
            const chase = 0.5 + 0.5 * Math.cos((place[0] + place[1]) * 1.1 - this.shown * 9);
            const calm = smooth(1.2, 2, this.shown);

            return {
                lit: slammed * lit * mix(1, 0.35 + 0.65 * chase, calm),
                tone: chase > 0.5 ? CREAM : GOLD,
            };
        }

        const beat = this.world / BEAT % TUNE.beats;
        const late = read_late(at(VOICES, letter), beat, TUNE.beats) * BEAT;
        const struck = read_hit(Math.max(0, late - share * 0.05), 5) * mix(1, 0.45, this.color);
        const heard = this.tune.read_near(place);

        if (heard === null) return { lit: struck * lit, tone: CREAM };

        return heard.loud > struck
            ? { lit: heard.loud * lit, tone: heard.tone }
            : { lit: struck * lit, tone: CREAM };
    }
}
