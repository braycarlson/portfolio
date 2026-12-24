import { clamp, ease, smooth } from '@/explainers/engine/easing';
import { add, at, scale, subtract, VECTOR_ZERO, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { rotate, spin, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const BEAT = 60 / 84;
export const BEATS_PAINT = 11;
export const FREEZE_AT = 3.7;
export const ROUND = 16.4;

const EMBER = read_hex('ff8f6e');
const FREEZE_END = 12.2;
const MOUTH: Vector = Object.freeze([0.42, 0.12, -0.42] as const);
const PUSH: Vector = Object.freeze([-5.2, -1.5, 4.6] as const);
const SLIP_AT = 3.0;
const SLIP_DEGREES = 0.16 * 180 / Math.PI;
const SLIP_WAY: Vector = Object.freeze([2.30, -0.30, 0.6] as const);
const STILLS = Object.freeze([9, 8, FREEZE_AT + 0.6]);
const STRINGS = Object.freeze([1, 1, 2, 2, 3, 3, 2, 1, 3, 3, 3, 2, 2, 1, 0, 0] as const);

const GOALS = Object.freeze([
    Object.freeze([0.012, 1, 1] as const),
    Object.freeze([1, 0, 1] as const),
    Object.freeze([0.86, 1, 0] as const),
] as const);

const LOOK = create_look({ tones: read_tones(['4463ff', 'b9c6ff', 'f6cf86', 'fff3dc']) });

const NARROW: Shot = Object.freeze({
    angle: 38.7,
    eye: [-7, 6.6, 47],
    goal: [0.2, 7.75, 1.6],
    shift: [0.02, 0.30],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 10.5, eye: [-10, 7.4, 47], goal: [-0.4, 10.9, 2], shift: [0.26, 0] },
    narrow: [NARROW, NARROW, NARROW],
    opening: [BEAT * 1.5, BEAT * (BEATS_PAINT + 0.5)],
    shots: [
        { angle: 26.5, eye: [-7, 6.6, 47], goal: [0.3, 7.75, 1.6], shift: [0.28, 0] },
        { angle: 26.5, eye: [-1.5, 5.4, 47], goal: [0.3, 7.85, 1.6], shift: [0.24, 0] },
        { angle: 17.2, eye: [-3.5, 7.4, 47], goal: [0.9, 11.95, 1.6], shift: [0.27, 0] },
    ],
    sway: 1,
} as const);

export class Assertions implements Scene {
    public readonly stills = STILLS;
    private readonly camera: Camera;
    private readonly cast: Cast;
    private alarm = 0;
    private haze = 0;
    private paint = 1;
    private slip = 0;
    private title = 1;
    private world = 0;

    private constructor(cast: Cast) {
        assert(cast.layout.loop !== null, 'the player has nothing to play');

        this.camera = new Camera(PLAN);
        this.cast = cast;
    }

    public static async load(library: Library): Promise<Assertions> {
        assert(library !== null, 'a scene takes its props from the library');

        return new Assertions(await library.load(layout, address));
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'time ran backwards');
        assert(now.step < STILLS.length, 'the scene has no such step');

        const turned = now.step === 2 ? now.since % ROUND : 0;
        const frozen = turned > FREEZE_AT && turned < FREEZE_END;
        const passed = frozen ? 0 : now.spent;
        const held = frozen ? turned - FREEZE_AT : 0;
        this.world += passed;
        this.settle(now, turned);
        this.pose(now);

        const ember = this.cast.read_drawn('ember');
        const breath = this.read_breath();

        return {
            casts: [this.cast],
            clock: now.since,
            front: 0.35 + 0.65 * this.paint,
            glows: [{
                halo: 0.055,
                place: ember,
                size: 0.1,
                tint: scale(EMBER, this.read_ember()),
            }],
            haze: this.haze * (1 - 0.42 * this.alarm),
            inks: [],
            look: LOOK,
            passed,
            shot: this.camera.advance(now, {
                angle: -held * 0.16,
                eye: [held * 0.75, 0, 0],
                stays: 0,
            }),
            smokes: [
                { breath: 1, from: ember, push: VECTOR_ZERO },
                { breath, from: add(ember, MOUTH), push: scale(PUSH, 0.45 + 0.55 * breath) },
            ],
            time: this.world,
        };
    }

    private pose(now: Now): void {
        assert(now.started >= 0, 'the scene never opened');

        this.cast.sample(this.world);

        const pivot = this.cast.read_spot('shoulder');
        const tilted = spin([0, 0, 1], this.slip * SLIP_DEGREES);

        for (const ghost of this.cast.layout.bones.filter((name) => name.startsWith('Ghost'))) {
            const { shift, turned } = this.cast.read(ghost.slice('Ghost'.length));
            const swung = add(pivot, rotate(tilted, subtract(shift, pivot)));
            this.cast.move(ghost, turn(tilted, turned), add(swung, scale(SLIP_WAY, this.slip)));
        }

        const grown = this.read_grown(now);
        const cover = smooth(0, 0.04, this.paint);
        const light = this.paint * (1 - 0.66 * this.alarm);
        this.cast.level('player', { cover, grown, light });
        this.cast.level('arm', { cover, grown, light: this.paint * (1 + 0.25 * this.alarm) });
        this.cast.level('title', { cover: this.title, grown, light });

        for (const [string, swing] of this.read_pluck().entries()) {
            this.cast.level(`string_${string}`, { cover, even: 1, grown, light, swing });
        }
    }

    private read_breath(): number {
        const bar = this.world / BEAT % 16 / 16;
        const breath = smooth(0.29, 0.35, bar) * (1 - smooth(0.36, 0.46, bar));
        assert(breath >= 0, 'nobody breathes less than nothing');

        return breath;
    }

    private read_ember(): number {
        const bar = this.world / BEAT % 16 / 16;
        const drawn = smooth(0.02, 0.09, bar) * (1 - smooth(0.12, 0.24, bar));
        const flicker = Math.sin(this.world * 9.1) * Math.sin(this.world * 5.3);
        const ember = 0.42 + 1.5 * drawn + 0.06 * flicker;
        assert(ember > 0, 'the cigarette went out');

        return ember;
    }

    private read_grown({ started, step }: Now): number {
        assert(started >= 0, 'the scene never opened');
        assert(step >= 0, 'the steps are counted from zero');

        if (step > 0) return 1;

        const beats = Math.max(0, started / BEAT - 1.5);
        const whole = Math.floor(beats);
        const grown = (whole + smooth(0, 0.72, beats - whole)) / (BEATS_PAINT - 1.5);
        assert(grown >= 0, 'the paint never dries backwards');

        return clamp(grown, 0, 1);
    }

    private read_pluck(): readonly number[] {
        const beats = this.world / BEAT;
        const levels = [0, 0, 0, 0];

        for (let past = 0; past < 3; past += 1) {
            const beat = Math.floor(beats) - past;

            if (beat < 0) break;

            const string = at(STRINGS, beat % STRINGS.length);
            const left = Math.exp(-(beats - beat) * BEAT * 2.4) * smooth(0, 0.06, beats - beat);
            levels[string] = Math.max(at(levels, string), left);
        }

        return levels;
    }

    private settle({ spent, step }: Now, turned: number): void {
        assert(spent >= 0, 'time ran backwards');
        assert(step >= 0, 'the steps are counted from zero');
        assert(turned >= 0, 'the round never began');

        const [haze, paint, title] = at(GOALS, step);
        this.haze = ease(this.haze, haze, step === 1 ? 2.6 : 4.5, spent);
        this.paint = ease(this.paint, paint, step === 1 ? 9 : 5, spent);
        this.title = ease(this.title, title, 5, spent);

        if (step === 2) {
            const slipped = smooth(SLIP_AT, FREEZE_AT + 0.05, turned);
            const stopped = smooth(FREEZE_AT, FREEZE_AT + 0.12, turned);
            this.slip = slipped * (1 - smooth(FREEZE_END, FREEZE_END + 0.35, turned));
            this.alarm = stopped * (1 - smooth(FREEZE_END - 0.2, FREEZE_END + 0.2, turned));
        } else {
            this.slip = ease(this.slip, 0, 11, spent);
            this.alarm = ease(this.alarm, 0, 8, spent);
        }
    }
}
