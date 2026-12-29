import { assert } from '@/assert';
import { ease, mix, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    distance,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL } from '../../engine/basis';
import { Cat } from '../../band/cat';
import { Camera, is_slim, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { read_beam, read_lit, read_middle, type Beam } from './beam';
import { Crew, HAUL, HAUL_LONG } from './crew';
import { CASES, PULL, Rack } from './rack';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Glow, Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import cast_address from './cast.bin?url';
import cast_layout from './cast.json';

export const CLICK = 1.1;
export const LAMP_ON = 0.6;

const CAT_JUMP = 2.1;
const CAT_SEAT: Vector = Object.freeze([5.7, 1.32, 0.05] as const);
const DARK = 0.005;
const EMBER = read_hex('ff6a2a');
const HELD = 0.995;
const LAMP_WARM = 1.1;
const MARK_GAP = 3;
const TITLE_NARROW: Vector = Object.freeze([9.0, 8.9, -4] as const);
const STILLS = Object.freeze([7.6, 6.5, 8]);
const WARM = read_hex('ffe2a0');

const LOOK_LAMP: Look = create_look({
    haze_deep: read_hex('032422'),
    haze_middle: read_hex('a8701a'),
    haze_pale: read_hex('ffe6ac'),
    lamp: [22.5, 25.8, -26],
    lamp_goal: [2, 8, 10],
    lamp_power: 0.17,
    smoke_back: read_hex('fff1d2', 1.4),
    smoke_front: [0.17, 0.24, 0.22],
    tones: read_tones([
        'fff0d6',
        '1f9a92',
        'ff7a3c',
        '3fdccb',
        'f2b035',
        'ffcf9e',
        '05070c',
        'dcff5e',
    ]),
});

const LOOK_BEAM: Look = Object.freeze({
    ...LOOK_LAMP,
    blades: 0,
    cone: [0.972, 0.995, 0.2, 0.022],
    fill: 0.0016,
    haze_deep: read_hex('0a1512'),
    lamp_power: 4,
    mist_least: 0.34,
    shade_angle: 44,
    smoke_front: [0.07, 0.1, 0.09],
    split: 57,
    veil: 0.5,
} as const);

const ALL: Shot = Object.freeze({
    angle: 25.6,
    eye: [1, 12.6, 56],
    goal: [0.6, 11.9, 0],
    shift: [0, 0],
} as const);

const NEAR: Shot = Object.freeze({
    angle: 24.8,
    eye: [-6, 10.8, 55.4],
    goal: [-1.1, 11.2, 0],
    shift: [0, 0],
} as const);

const TALL: Shot = Object.freeze({
    angle: 43,
    eye: [1, 12.6, 56],
    goal: [3.9, 14.6, 0],
    shift: [0, 0.23],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...ALL, angle: 16, goal: [-2.2, 13.4, 0] },
    narrow: [TALL, { ...TALL, goal: [3.6, 14.6, 0] }, TALL],
    opening: [2.6, 5.2],
    shots: [ALL, NEAR, ALL],
    sway: 0.8,
} as const);

export class NounsAndVerbs implements Scene {
    public readonly peak = { fixed: 0.39, pixels: 0.82 };
    public readonly start = { fixed: 0.12, pixels: 0.61 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly cat: Cat;
    private readonly crew: Crew;
    private readonly rack = new Rack();
    private beam: Beam = Object.freeze({ goal: Object.freeze([6, 20, 3] as const), stop: 0 });
    private cold = true;
    private lamp = 0;
    private lit = 1;
    private pulls = 0;
    private title = 0;
    private world = 0;

    private constructor(cast: Cast, cat: Cat) {
        assert(cast.layout.bones.length > 1, 'the cast has fewer than 2 bones');
        assert(cat !== null, 'the cat is null');

        this.cast = cast;
        this.cat = cat;
        this.crew = new Crew(cast);
    }

    public static async load(library: Library): Promise<NounsAndVerbs> {
        assert(library !== null, 'the library is null');

        const cast = await library.load(cast_layout, cast_address);
        const cat = new Cat(cast, library.ink('tail', { points: 28, strokes: 2 }, ['tail']));

        return new NounsAndVerbs(cast, cat);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { cast, rack } = this;
        this.world += now.spent;
        cast.dye(LOOK_LAMP.tones);
        cast.put(VECTOR_ZERO, 0);
        cast.move('title', BASIS_STILL, is_slim(now.aspect) ? TITLE_NARROW : VECTOR_ZERO);
        cast.move('world', BASIS_STILL, VECTOR_ZERO);
        this.switch_lights(now);
        rack.advance(now);
        rack.hang(cast, this.world);
        this.pull(now);
        this.sit_cat(now);
        this.crew.play(this.world, { goal: this.beam.goal, lit: this.lit, pulls: this.pulls });
        const flash = this.read_flash(now);
        this.paint(now, flash);

        return {
            casts: [cast],
            clock: now.since,
            front: Math.max(flash, this.lamp),
            glows: this.read_glows(flash),
            haze: flash > 0 ? flash : this.lamp,
            inks: this.cat.inks,
            look: this.read_look(flash),
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 0.8, from: cast.read_drawn('ember'), push: VECTOR_ZERO, size: 0.8 }],
            time: this.world,
        };
    }

    private paint({ since, started, step }: Now, flash: number): void {
        assert(since >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');
        assert(flash >= 0, 'the brightness of the flash is negative');

        const { beam, cast, lamp, rack } = this;
        const sorted = smooth(0.9, 1, rack.sorted);

        for (let index = 0; index < CASES; index += 1) {
            const lit = flash * read_lit(beam, read_middle(index, rack), 2.6);
            const label = Math.max(lamp, 0.035 * flash + lit);
            const wave = sorted * 0.25 * Math.max(0, Math.sin(this.world * 2.2 - index * 0.5));
            cast.level(`case_${index}`, { light: Math.max(lamp * 0.8, 0.07 * flash + lit * 0.7) });
            cast.level(`first_${index}`, { light: label * (1 + wave) });

            for (const part of ['bad', 'kin', 'kind', 'then']) {
                cast.level(`${part}_${index}`, { light: label });
            }
        }

        const eyes = flash * read_lit(beam, cast.read_spot('cat_eyes'), 0.8);
        cast.level('cat', { light: Math.max(lamp, 0.03 * flash + eyes * 0.8) });
        cast.level('eyes', { light: Math.max(lamp, eyes * 1.7) });
        cast.level('hand', { light: Math.max(lamp, 0.36 * flash) });
        cast.level('haul', { light: Math.max(lamp, 0.14 * flash) });
        cast.level('ropes', { light: Math.max(lamp * 0.55, flash * 0.07) });
        cast.level('torch', { light: Math.max(lamp, 0.6 * flash) });
        cast.level('lens', { light: flash * 2.4 });
        cast.level('title', { grown: this.title, light: Math.max(lamp, 0.42 * flash) });
        this.cat.swing(this.world, {
            curled: rack.read_hop(),
            hangs: 1,
            light: Math.max(lamp, 0.03 * flash + eyes * 0.7),
        });
    }

    private pull({ since, spent, step }: Now): void {
        assert(since >= 0, 'the elapsed time is negative');
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');

        const { cast } = this;
        const works = [false, since > 1, since > 0.3][step] ?? false;
        const most = step === 1 ? 1 + CASES * PULL : 0.3 + 7 * PULL;
        const busy = works && since < most;
        const whole = Math.ceil(this.pulls - 0.0001);
        const next = this.pulls + spent / PULL;
        this.pulls = busy ? next : Math.min(next, whole);
        const run = this.pulls % 1;
        const travel = (Math.floor(this.pulls) + smooth(0, 0.86, run)) * HAUL_LONG;
        const [x, , z] = HAUL;
        cast.move('haul', BASIS_STILL, [x, 0, z]);
        cast.move('marks_down', BASIS_STILL, [x, MARK_GAP - travel % MARK_GAP, z]);
        cast.move('marks_up', BASIS_STILL, [x, travel % MARK_GAP - MARK_GAP, z]);
    }

    private read_flash({ started, step }: Now): number {
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');

        if (step > 0) return 0;

        if (this.lamp > DARK) return 0;

        if (this.lit < HELD) return 0;

        if (started < CLICK) return 0;

        const late = Math.min(started - CLICK, 1);

        return late < 0.07 ? 0.5 : mix(0.9, 1, smooth(0.07, 0.3, late));
    }

    private read_glows(flash: number): readonly Glow[] {
        assert(flash >= 0, 'the brightness of the flash is negative');

        const { beam, cast, lamp } = this;
        const drag = Math.max(0, Math.sin(this.world * 1.4)) ** 2 * (1 - 0.7 * lamp);

        const ember: Glow = {
            halo: 0.05 + 0.07 * drag,
            place: cast.read_drawn('ember'),
            size: 0.11 + 0.05 * drag,
            tint: scale(EMBER, 0.6 + 1.2 * drag),
        };

        if (flash === 0) return [ember];

        const lens = cast.read_drawn('lens');
        const way = normalize(subtract(cast.read_drawn('ahead'), lens));
        const far = distance(beam.goal, lens);

        return [
            ember,
            { halo: 0.3, place: lens, size: 0.8, tint: scale(WARM, flash * 0.5) },
            {
                halo: 0,
                place: add(lens, scale(way, far - 0.3)),
                size: 4.4,
                tint: scale(WARM, flash * 0.028),
            },
        ];
    }

    private read_look(flash: number): Look {
        assert(flash >= 0, 'the brightness of the flash is negative');

        const { beam, cast, lamp } = this;

        if (flash === 0) return { ...LOOK_LAMP, smoke_back: scale(LOOK_LAMP.smoke_back, lamp) };

        const lens = cast.read_spot('lens');

        return { ...LOOK_BEAM, lamp: lens, lamp_goal: beam.goal, shade_goal: beam.goal };
    }

    private sit_cat({ spent, step }: Now): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');

        const { cast, cat, rack } = this;
        const goal = step === 0 ? cast.read_drawn('lens') : [-1, 15, 9] as const;
        const seat = add(CAT_SEAT, [0, rack.read_hop() * CAT_JUMP, 0]);
        cat.sit(add(rack.read(0).place, seat), goal, spent);
        cat.blink(this.world);
    }

    private switch_lights({ since, spent, started, step }: Now): void {
        assert(since >= 0, 'the elapsed time is negative');
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');

        if (step === 0) {
            this.cold = true;
            this.lamp = ease(this.lamp, 0, 18, spent);
            this.lit = this.lamp > DARK ? this.lit : ease(this.lit, 1, 20, spent);
            this.title = Math.min(1, this.title + (started > 4.6 ? spent / 1.8 : 0));
            const eyes = this.cast.read_spot('cat_eyes');
            this.beam = read_beam(Math.max(0, since - 0.6), this.rack, eyes);

            return;
        }

        this.cold = this.cold && since < LAMP_WARM;
        const buzz = this.cold ? 0.55 + 0.45 * Math.sin(since * 61) * Math.sin(since * 23) : 1;
        const power = since > LAMP_ON || !this.cold ? 1 : 0;
        this.lamp = ease(this.lamp, power * buzz, power === 1 ? 9 : 20, spent);
        this.lit = ease(this.lit, 0, 7, spent);
        this.title = Math.min(1, this.title + spent / 1.2);
        const top = at(this.rack.read(0).place, 1);
        const goal: Vector = [9, step === 1 ? 15 : Math.max(10, top), 1];
        this.beam = { goal, stop: 0 };
    }
}
