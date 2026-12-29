import { assert } from '@/assert';
import { clamp, ease, smooth } from '@/philosophy/engine/easing';
import { add, at, scale, subtract, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { Bassist } from '../../band/bassist';
import { STRINGS } from '../../band/fingerboard';
import { rotate, spin, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { BEAT, WALK } from './parts';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const BEATS_PAINT = 11;
export const FREEZE_AT = 3.7;
export const ROUND = 16.4;

const EMBER = read_hex('ff8f6e');
const FREEZE_END = 12.2;
const GHOST = 'Ghost';
const MOUTH: Vector = Object.freeze([0.42, 0.12, -0.42] as const);
const PUSH: Vector = Object.freeze([-5.2, -1.5, 4.6] as const);
const SLIP_AT = 3.0;
const SLIP_DEGREES = 0.16 * 180 / Math.PI;
const SLIP_WAY: Vector = Object.freeze([2.30, -0.30, 0.6] as const);
const STILLS = Object.freeze([9, 8, FREEZE_AT + 0.6]);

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
    public readonly peak = { fixed: 0.44, pixels: 0.87 };
    public readonly start = { fixed: 0.1, pixels: 0.48 };
    public readonly stills = STILLS;
    private readonly bassist: Bassist;
    private readonly camera: Camera;
    private readonly cast: Cast;
    private readonly ghosts: readonly string[];
    private alarm = 0;
    private haze = 0;
    private paint = 1;
    private slip = 0;
    private title = 1;
    private world = 0;

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');

        this.bassist = new Bassist(cast);
        this.camera = new Camera(PLAN);
        this.cast = cast;
        this.ghosts = cast.layout.bones.filter((name) => name.startsWith(GHOST));
        assert(this.ghosts.length > 0, 'the cast has no ghost bones');
    }

    public static async load(library: Library): Promise<Assertions> {
        assert(library !== null, 'the library is null');

        return new Assertions(await library.load(layout, address));
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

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
        assert(now.started >= 0, 'the scene time is negative');

        const grown = this.read_grown(now);
        const cover = smooth(0, 0.04, this.paint);
        const light = this.paint * (1 - 0.66 * this.alarm);

        this.bassist.play({
            beat: this.world / BEAT,
            energy: 1,
            grown,
            light,
            time: this.world,
        }, { line: WALK, time: this.world });

        this.slip_arm();
        this.cast.level('arm', { cover, grown, light: this.paint * (1 + 0.25 * this.alarm) });
        this.cast.level('bass', { cover });
        this.cast.level('player', { cover });
        this.cast.level('title', { cover: this.title, grown, light });

        for (let string = 0; string < STRINGS; string += 1) {
            this.cast.level(`string_${string}`, { cover, even: 1 });
        }
    }

    private read_breath(): number {
        const bar = this.world / BEAT % 16 / 16;
        const breath = smooth(0.29, 0.35, bar) * (1 - smooth(0.36, 0.46, bar));
        assert(breath >= 0, 'the breath level is negative');

        return breath;
    }

    private read_ember(): number {
        const bar = this.world / BEAT % 16 / 16;
        const drawn = smooth(0.02, 0.09, bar) * (1 - smooth(0.12, 0.24, bar));
        const flicker = Math.sin(this.world * 9.1) * Math.sin(this.world * 5.3);
        const ember = 0.42 + 1.5 * drawn + 0.06 * flicker;
        assert(ember > 0, 'the brightness of the ember is not positive');

        return ember;
    }

    private read_grown({ started, step }: Now): number {
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');

        if (step > 0) return 1;

        const beats = Math.max(0, started / BEAT - 1.5);
        const whole = Math.floor(beats);
        const grown = (whole + smooth(0, 0.72, beats - whole)) / (BEATS_PAINT - 1.5);
        assert(grown >= 0, 'the growth is negative');

        return clamp(grown, 0, 1);
    }

    private settle({ spent, step }: Now, turned: number): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');
        assert(turned >= 0, 'the time in the round is negative');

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
    private slip_arm(): void {
        assert(this.slip >= 0, 'the slip of the arm is negative');
        assert(this.ghosts.length > 0, 'the cast has no ghost bones');

        const pivot = this.cast.read_spot('shoulder');
        const tilted = spin([0, 0, 1], this.slip * SLIP_DEGREES);

        for (const ghost of this.ghosts) {
            const { shift, turned } = this.cast.read(ghost.slice(GHOST.length));
            const swung = add(pivot, rotate(tilted, subtract(shift, pivot)));
            this.cast.move(ghost, turn(tilted, turned), add(swung, scale(SLIP_WAY, this.slip)));
        }
    }
}
