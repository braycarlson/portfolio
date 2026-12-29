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
import { add, at, normalize, scale, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, spin, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { EMPTY, paint_drink, paint_stream } from './pour';
import { NEVER, POURS } from './pours';
import { DRAIN_LONG, paint_spill } from './spill';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const CUBES = Object.freeze([0, 1] as const);
const GLASSES = 7;
const GRIP_AT = 9.9;
const LINE = 4.72;
const MOUTH_AT = 22;
const RIM = 7.5;
const TILT_POUR = 104;
const TILT_REST = 76;
const WARM = read_hex('ff9a2e');

const EMBER = read_hex('ff8f6e');
const MOUTH_POUR: Vector = Object.freeze([1.5, 10.3, 0.2] as const);
const MOUTH_REST: Vector = Object.freeze([4.4, 13.6, -0.4] as const);
const STILLS = Object.freeze([11.6, 9, 8.9]);

const LOOK = create_look({
    floor_edge: [-17, 9],
    haze_deep: read_hex('05283a'),
    haze_middle: read_hex('2f9ab8'),
    haze_pale: read_hex('ffe6bd'),
    lamp: [6, 17, -26],
    lamp_goal: [-3, 6, 12],
    shade_angle: 74,
    shade_goal: [0, 6, 1],
    smoke_back: read_hex('dff4ff', 1.5),
    tones: read_tones([
        'ff9626',
        '8fcbff',
        'fff3dc',
        'ff5470',
        '8a74ff',
        'd6ecff',
        '2f8fa8',
        'ffc861',
    ]),
});

const NARROW: Shot = Object.freeze({
    angle: 48,
    eye: [-5, 10, 47],
    goal: [4.4, 5.4, 0],
    shift: [0, 0.30],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 14, eye: [-8, 10, 47], goal: [0.4, 6.2, 0], shift: [0.22, 0] },
    narrow: [NARROW, NARROW, { ...NARROW, goal: [3.8, 5.4, 0] }],
    opening: [0.4, 4.6],
    shots: [
        { angle: 30, eye: [-5, 10.4, 47], goal: [3.2, 5.35, 0], shift: [0.24, 0] },
        { angle: 29, eye: [-3, 9.8, 47], goal: [3.2, 5.45, 0], shift: [0.24, 0] },
        { angle: 35, eye: [-11, 13.4, 47], goal: [2.0, 5.2, 0], shift: [0.24, 0] },
    ],
    sway: 0.9,
} as const);

interface Glass {
    goal: number;
    level: number;
    line: number;
    slosh: Sprung;
    slot: number;
}

export class ExplicitLimits implements Scene {
    public readonly peak = { fixed: 0.42, pixels: 1.04 };
    public readonly start = { fixed: 0.16, pixels: 0.45 };
    public readonly stills = STILLS;
    private readonly bartender: Figure;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly glasses: readonly Glass[];
    private readonly ink: Ink;
    private clock = 0;
    private drained = DRAIN_LONG;
    private spilled = 0;
    private step = 0;
    private stopped = NEVER;
    private wide = 0;
    private world = 0;

    private constructor(cast: Cast, ink: Ink) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(ink !== null, 'the ink is null');

        this.bartender = new Figure(cast, 'arm.');
        this.cast = cast;
        this.ink = ink;
        this.glasses = Array.from({ length: GLASSES }, (_, index) => ({
            goal: index,
            level: index > 0 ? LINE : EMPTY,
            line: index > 0 ? 1 : 0,
            slosh: { speed: 0, value: 0 },
            slot: index,
        }));
    }

    public static async load(library: Library): Promise<ExplicitLimits> {
        assert(library !== null, 'the library is null');

        const cast = await library.load(layout, address);
        const size = { points: 40, strokes: 150 };

        return new ExplicitLimits(cast, library.ink('explicit-limits', size, [
            'liquid',
            'stream',
            'splash',
            'spill',
        ]));
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        this.world += now.spent;
        this.advance(now);
        this.slide(now.spent);
        this.pose_bottle();
        this.pose_glasses(now);
        this.paint();

        const ember = this.cast.read_drawn('ember');
        const { level } = this.front();
        const warm = smooth(EMPTY, RIM, level) * smooth(0.2, 3.4, now.started);

        return {
            casts: [this.cast],
            clock: this.clock,
            front: 1,
            glows: [
                { halo: 0.05, place: ember, size: 0.34, tint: scale(EMBER, 0.5) },
                { halo: 1, place: [0, level * 0.5, 0], size: 3.4, tint: scale(WARM, 0.05 * warm) },
            ],
            haze: smooth(0.2, 3.4, now.started) * 0.86,
            inks: [this.ink],
            look: LOOK,
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 1, from: ember, push: VECTOR_ZERO, size: 1.9 }],
            time: this.world,
        };
    }

    private advance({ spent, step }: Now): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');

        if (step !== this.step) {
            this.step = step;
            this.serve();
        }

        this.clock += spent;

        const { end, from, rate, stop } = at(POURS, step);

        if (this.clock > end) {
            const late = this.clock - end;
            this.serve();
            this.clock = late;
        }

        const glass = this.front();
        const most = step === 0 ? RIM : LINE;
        const full = glass.level >= most;
        const late = step === 0 ? this.clock > stop : full;
        const flows = this.clock > from + 0.24 && this.clock < this.stopped;

        if (late) this.stopped = Math.min(this.stopped, this.clock);

        if (flows) glass.level = Math.min(most, glass.level + rate * spent);

        this.spilled += step === 0 && full ? spent : 0;
        glass.line = this.read_line(glass.line, spent);
        this.wide = ease(this.wide, step === 2 ? 1 : 0, 3, spent);

        if (this.drained >= DRAIN_LONG) return;

        this.drained += spent;
        this.spilled = this.drained < DRAIN_LONG ? this.spilled : 0;
    }

    private front(): Glass {
        const glass = this.glasses.find(({ goal }) => goal === 0);
        assert(glass !== undefined, 'the glass under the bottle is missing');

        return glass;
    }

    private paint(): void {
        this.ink.clear();
        this.ink.level('liquid', { even: 1 });
        this.ink.level('spill', { slide: this.world * 3 });
        this.ink.level('stream', { slide: this.world * 26 });

        paint_spill(this.ink, {
            drained: this.drained < DRAIN_LONG ? this.drained : 0,
            spent: this.spilled,
            time: this.world,
        });

        for (const { level, slosh, slot } of this.glasses) {
            if (slot > GLASSES - 2.1) continue;

            const middle = this.place(slot);
            paint_drink(this.ink, { level, middle, slosh: slosh.value }, this.world);
        }

        const { from } = at(POURS, this.step);
        const to = clamp((this.clock - from) / 0.24, 0, 1);
        const gone = clamp((this.clock - this.stopped) / 0.2, 0, 1);

        if (gone >= to) return;

        const { shift, turned } = this.cast.read('bottle');
        const mouth = add(rotate(turned, [0.55, MOUTH_AT, 0]), shift);
        const { level } = this.front();
        paint_stream(this.ink, { from: gone, level, mouth, to }, this.world);
    }

    private place(slot: number): Vector {
        assert(Number.isFinite(slot), 'the slot is not finite');

        const parked = Math.sign(slot) * 14 * smooth(0.55, 1, Math.abs(slot));
        const near: Vector = [slot * -30 - parked, 0, 0];
        const wide: Vector = slot > 0
            ? [slot * -5.4 - 2.2 * smooth(0, 1, slot), 0, slot * -5.2]
            : [slot * -20, 0, slot * -5];

        return mix_vector(near, wide, this.wide);
    }

    private pose_bottle(): void {
        const { from } = at(POURS, this.step);
        const down = smooth(from - 0.55, from + 0.05, this.clock);
        const up = smooth(this.stopped - 0.06, this.stopped + 0.6, this.clock);
        const poured = down * (1 - up);
        const breath = Math.sin(this.world * 1.3);
        const held = spin([0, 0, 1], mix(TILT_REST, TILT_POUR, poured) + 0.6 * breath);
        const mouth = add(mix_vector(MOUTH_REST, MOUTH_POUR, poured), [0, 0.06 * breath, 0]);
        const axis = rotate(held, [0, 1, 0]);
        const grip = add(mouth, scale(axis, GRIP_AT - MOUTH_AT));
        this.cast.pin('bottle', held, [0, MOUTH_AT, 0], mouth);

        const inward = normalize(add(scale(rotate(held, [1, 0, 0]), -1), [0, 0, 0.30]));
        const bar = { inward, place: grip, way: scale(axis, -1) };
        const arm = {
            ...this.bartender.hold('Left', this.cast.read_grip('bottle'), bar),
            pole: [1, -0.5, 0.2] as const,
        };
        const shoulder = this.bartender.rest('LeftArm');
        const hips = this.bartender.rest('Hips');
        const lean = add(add(grip, [18, 13, -30]), add(hips, scale(shoulder, -1)));
        const leg = { ankle: [0, -80, 0] as const, pole: [0, 0, 1] as const, toes: 0, yaw: 0 };

        this.bartender.pose({
            arms: { Left: arm, Right: { ...arm, place: [-60, 0, 0] } },
            chest: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
            head: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
            hips: BASIS_STILL,
            legs: { Left: leg, Right: leg },
            place: lean,
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
    }

    private pose_glasses({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const grown = smooth(0.2, 2.6, started);

        for (const [index, glass] of this.glasses.entries()) {
            const place = this.place(glass.slot);
            const near = 1 - smooth(GLASSES - 3, GLASSES - 2.1, glass.slot);
            this.cast.move(`glass_${index}`, BASIS_STILL, place);
            this.cast.level(`line_${index}`, { grown: glass.line, light: near });
            this.cast.level(`glass_${index}`, { grown, light: near });
            this.cast.level(`back_${index}`, { grown, light: 0.42 * near });
            this.cast.level(`ice_${index}`, { grown, light: near });
            this.pose_ice(glass, index, near > 0.01 ? place : [0, -200, 0]);
        }

        this.cast.move('tray', BASIS_STILL, [12.4, 0, -3.5]);

        for (const group of ['bar', 'bottle', 'label', 'arm', 'tray']) {
            this.cast.level(group, { grown });
        }

        this.cast.level('title', { grown: smooth(1.2, 4.2, started) });
    }

    private pose_ice({ level, slosh }: Glass, index: number, place: Vector): void {
        assert(level >= EMPTY, 'the level is below the level of an empty glass');
        assert(Number.isFinite(slosh.value), 'the slosh angle is not finite');
        assert(index >= 0, 'the glass index is negative');
        assert(place.length === 3, 'the glass position does not have 3 coordinates');

        const floats = smooth(2.2, 3.4, level);

        for (const cube of CUBES) {
            const swell = Math.sin(this.world * 1.9 + cube * 2 + index) * 0.08 * floats;
            const rest = cube === 0 ? 2.72 : 4.7;
            const lift = Math.max(rest, level - 0.62 + cube * 0.5) + swell;
            const lean = 9 + 9 * cube + Math.sin(this.world * 0.7 + index + cube) * 5 * floats;
            const yaw = 24 + cube * 41 + index * 30 + this.world * 3 * floats;
            const turned = turn(spin([0, 1, 0], yaw), spin([0, 0, 1], lean + slosh.value * 14));
            const aside: Vector = [cube === 0 ? -0.62 : 0.66, lift, cube * 0.5 - 0.1];
            this.cast.move(`ice_${index}_${cube}`, turned, add(place, aside));
        }
    }

    private read_line(line: number, spent: number): number {
        assert(line >= 0, 'the growth of the fill line is negative');
        assert(spent >= 0, 'the elapsed time is negative');

        if (this.step === 0) return ease(line, 0, 9, spent);

        return this.step === 1 ? smooth(0.9, 2.1, this.clock) : 1;
    }

    private serve(): void {
        for (const glass of this.glasses) {
            glass.goal += 1;

            if (glass.goal < GLASSES - 1) continue;

            glass.goal = 0;
            glass.slot = -1;
            glass.level = EMPTY;
            glass.line = this.step === 2 ? 1 : 0;
        }

        this.clock = 0;
        this.stopped = NEVER;
        this.drained = this.spilled > 0 ? 0 : DRAIN_LONG;
    }

    private slide(spent: number): void {
        assert(spent >= 0, 'the elapsed time is negative');

        for (const glass of this.glasses) {
            const slot = ease(glass.slot, glass.goal, this.step === 2 ? 7 : 4.5, spent);
            const push = spent > 0 ? (slot - glass.slot) / spent : 0;
            const pull = clamp(push * 0.5, -0.8, 0.8);
            glass.slosh = spent > 0 ? bob(glass.slosh, pull, 7, spent, 0.16) : glass.slosh;
            glass.slot = slot;

            const settles = this.step === 2 && glass.goal > 0;

            if (settles) glass.level = ease(glass.level, LINE, 5, spent);
        }
    }
}
