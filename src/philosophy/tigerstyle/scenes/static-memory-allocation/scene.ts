import { assert } from '@/assert';
import { clamp, ease, mix, smooth } from '@/philosophy/engine/easing';
import { add, at, scale, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { Drummer } from '../../band/drummer';
import {
    BEAT,
    read_late,
    read_rock,
    read_struck,
    TUNES,
    type Place,
    type Tune,
} from '../../band/groove';
import { KIT, ROCKS } from '../../band/kit';
import { hold_place, type Stand } from '../../band/stand';
import { spin, tilt, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const BREATH = 0.3;
export const START_AT = 6.8;
export const WAIT = at(TUNES, 1).rests * BEAT;

const COME_SECONDS = 0.9;
const EMBER = read_hex('ff8f6e');
const LEAVE_SECONDS = 0.7;
const SEAT_ASIDE = 0.7;
const STEP_OFF_SECONDS = 0.3;
const STEP_ON_SECONDS = 0.7;
const STILLS = Object.freeze([7.4, 5.4, 4.05]);

const LOOK = create_look({
    haze_deep: read_hex('34082c'),
    haze_middle: read_hex('d1407f'),
    haze_pale: read_hex('ffdcc2'),
    lamp: [-7, 16, -26],
    lamp_goal: [2, 7, 12],
    shade_angle: 66,
    shade_goal: [0, 7, 0],
    smoke_back: read_hex('ffe4ee', 1.5),
    split: 31,
    tones: read_tones([
        '8f7bff',
        'fff0d8',
        '27d3c3',
        'ffc53d',
        'dc9a45',
        'cfd6ff',
        'b9a8ff',
        'ff8f6e',
    ]),
});

const NARROW: Shot = Object.freeze({
    angle: 62,
    eye: [11, 13, 28],
    goal: [0.2, 7.4, 0],
    shift: [0, 0.26],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 16.5, eye: [6, 8, 30], goal: [-0.6, 3.6, 5], shift: [0.30, 0] },
    narrow: [NARROW, NARROW, NARROW],
    opening: [2.4, 5.8],
    shots: [
        { angle: 37.4, eye: [11, 13, 28], goal: [0.3, 7.1, 0], shift: [0.34, 0] },
        { angle: 37.4, eye: [8, 11.5, 29], goal: [1.4, 7.5, 0], shift: [0.32, 0] },
        { angle: 37.4, eye: [13, 14.5, 26.5], goal: [0.1, 7, 0], shift: [0.34, 0] },
    ],
    sway: 0.8,
} as const);

interface Prop {
    readonly away: Vector;
    readonly bones: readonly string[];
    readonly foot: Vector;
    readonly from: number;
    readonly name: string;
}

const PROPS: readonly Prop[] = Object.freeze([
    { away: [27, 0, 0], bones: ['kick', 'tom'], foot: [-0.6, 0, 4.9], from: 0.2, name: 'kick' },
    { away: [-8, 0, -46], bones: ['floor'], foot: [-4.9, 0, 0.9], from: 2.9, name: 'floor' },
    { away: [27, 0, 0], bones: ['snare'], foot: [1.75, 0, 1.0], from: 3.45, name: 'snare' },
    {
        away: [-8, 0, -46],
        bones: ['ride', 'stem_ride'],
        foot: [-7.4, 0, 0.8],
        from: 4.0,
        name: 'ride',
    },
    {
        away: [27, 0, 0],
        bones: ['hats', 'hats_low', 'stem_hats'],
        foot: [5.0, 0, 1.4],
        from: 4.55,
        name: 'hats',
    },
    {
        away: [27, 0, 0],
        bones: ['crash', 'stem_crash'],
        foot: [7.2, 0, 0.8],
        from: 5.1,
        name: 'crash',
    },
]);

const HATS = PROPS.findIndex(({ name }) => name === 'hats');
const KICK = PROPS.findIndex(({ name }) => name === 'kick');

export class StaticMemoryAllocation implements Scene {
    public readonly peak = { fixed: 0.35, pixels: 0.9 };
    public readonly start = { fixed: 0.17, pixels: 0.49 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly drummer: Drummer;
    private readonly placed: number[] = PROPS.map(() => 0);
    private readonly settled: number[] = PROPS.map(() => 0);
    private readonly sign: Cast;
    private beat = 0;
    private borrowed = 0;
    private clock = 0;
    private lit = 1;
    private looked = 0;
    private step = 0;
    private trod = 0;
    private waited = 0;
    private world = 0;

    private constructor(drummer: Drummer, sign: Cast) {
        assert(drummer !== null, 'the drummer is null');
        assert(sign.layout.groups.length === 1, 'the sign does not have 1 group');

        this.drummer = drummer;
        this.sign = sign;
    }

    public static async load(library: Library): Promise<StaticMemoryAllocation> {
        assert(library !== null, 'the library is null');

        const [drummer, sign] = await Promise.all([
            Drummer.load(library),
            library.load(layout, address),
        ]);

        return new StaticMemoryAllocation(drummer, sign);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        this.world += now.spent;
        this.advance(now);
        this.play_drums();
        this.pose_kit();
        this.show(now);

        const { cast } = this.drummer;
        const ember = cast.read_drawn('ember');
        const here = this.placed.reduce((sum, share) => sum + share, 0) / PROPS.length;

        return {
            casts: [cast, this.sign],
            clock: this.clock,
            front: 1,
            glows: [{ halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.5) }],
            haze: here ** 2 * mix(0.24, 1, this.lit),
            inks: [],
            look: LOOK,
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 1, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private advance({ spent, step }: Now): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');

        if (step !== this.step) {
            this.step = step;
            this.clock = 0;
        }

        for (const [index, { from }] of PROPS.entries()) {
            const share = at(this.placed, index);
            const stays = index === KICK && share > 0;
            const comes = step > 0 || this.clock > from || stays;
            const moved = comes ? spent / COME_SECONDS : -spent / LEAVE_SECONDS;
            this.placed[index] = clamp(share + moved, 0, 1);
            this.settled[index] = this.placed[index] < 1 ? 0 : at(this.settled, index) + spent;
        }

        const stands = at(this.placed, HATS) === 1;
        const stepped = stands ? spent / STEP_ON_SECONDS : -spent / STEP_OFF_SECONDS;
        this.trod = clamp(this.trod + stepped, 0, 1);
        this.looked = ease(this.looked, step === 0 ? this.read_look() : 0, 7, spent);

        const whole = this.placed.every((share) => share === 1);
        const ready = step === 0 || whole && (step === 1 || this.borrowed === 0);
        this.clock += ready ? spent : 0;
        this.read(spent);
    }

    private is_played(): boolean {
        assert(this.clock >= 0, 'the clock is negative');

        return this.step > 0 && this.clock >= BREATH;
    }

    private read(spent: number): void {
        assert(spent >= 0, 'the elapsed time is negative');

        const { beats } = at(TUNES, this.step);
        this.waited = 0;

        if (this.step === 1) {
            const long = beats * BEAT;
            const round = long + WAIT;
            const time = (this.clock - BREATH + round) % round;
            this.beat = Math.min(time / BEAT, beats - 0.0001);
            this.waited = Math.max(0, time - long);
            const gone = smooth(1.6, 3.2, this.beat);
            this.borrowed = gone * (1 - smooth(1.15, 2.35, this.waited));
        } else {
            const time = this.step === 0
                ? Math.max(0, this.clock - START_AT)
                : this.clock - BREATH;
            this.beat = (time / BEAT + beats) % beats;
            this.borrowed = Math.max(0, this.borrowed - spent / 1.2);
        }

        const quiet = this.waited > 0 && this.is_played();
        const pace = this.step === 1 ? 14 : 4;
        this.lit = ease(this.lit, quiet ? 0 : 1, quiet ? 9 : pace, spent);
    }

    private play_drums(): void {
        const { drummer, step, waited } = this;
        const again = smooth(WAIT - 0.3, WAIT - 0.1, waited);
        const energy = 1 - smooth(0, 0.3, waited) * (1 - again);
        const missed = -smooth(0, 0.16, waited) * (1 - smooth(1.05, 1.6, waited));
        const wound = smooth(1.1, 1.8, waited) * (1 - smooth(WAIT - 0.22, WAIT, waited));
        const search = 46 * smooth(0, 0.5, waited) * (1 - smooth(1.5, 2.4, waited));
        drummer.cast.dye(LOOK.tones);
        drummer.cast.put(VECTOR_ZERO, 0);

        drummer.play({
            beat: this.read_beat(),
            energy: step === 0 ? 0 : energy,
            grown: 1,
            light: 1,
            time: this.world,
        }, {
            hands: step === 0 ? this.read_hands() : smooth(0.7, 1, Math.min(...this.placed)),
            look: search + this.looked,
            raised: missed + wound,
            tread: this.trod,
            tune: at(TUNES, step),
        });
    }

    private pose_crash(stand: Stand, rock: number): void {
        assert(Number.isFinite(rock), 'the angle of the cymbal is not finite');
        assert(stand.shift.length === 3, 'the stand shift does not have 3 coordinates');

        const { axis, top } = KIT.crash;
        const [x = 0, y = 0, z = 0] = top;
        const [a = 0, b = 1, c = 0] = axis;
        const away = this.borrowed;
        const lifted = smooth(0, 0.22, away);
        const flown = Math.max(0, away - 0.10) / 0.9;
        const path: Vector = [27 * flown ** 1.6, lifted * 1.5 + flown * 2.2, -6 * flown];
        const landed = this.waited > 2.35 ? this.waited - 2.35 : 0;
        const wobble = landed > 0 ? 13 * Math.exp(-3.2 * landed) * Math.sin(landed * 17) : 0;
        const whirl = spin([a, b, c], away * 1300);
        const lean = tilt(rock + wobble + 24 * lifted * (1 - flown), 0, wobble * 0.7 - 16 * flown);
        const place = add(hold_place([x, y, z], stand), path);
        this.drummer.cast.pin('crash', turn(lean, whirl), [x, y, z], place);
    }

    private pose_kit(): void {
        const { cast } = this.drummer;
        const tune = at(TUNES, this.step);

        for (const [index, { away, bones, foot, name }] of PROPS.entries()) {
            const share = at(this.placed, index);
            const late = at(this.settled, index);
            const stopped = share < 1 ? 0 : 3.2 * Math.exp(-5 * late) * Math.sin(late * 17);
            const lean = tilt(0, 0, away[0] > 0 ? stopped : -stopped);
            const stand = { foot, lean, shift: scale(away, (1 - share) ** 3) };
            const place = hold_place(foot, stand);

            for (const bone of bones) cast.pin(bone, lean, foot, place);

            if (name === 'crash') this.pose_crash(stand, this.read_rock(tune, 'crash') + stopped);

            if (name === 'hats') this.drummer.place_hats(stand);

            if (name === 'kick') this.sign.pin('kick', lean, foot, place);

            if (name === 'ride') this.pose_ride(stand, this.read_rock(tune, 'ride') + stopped);
        }
    }

    private pose_ride(stand: Stand, rock: number): void {
        assert(Number.isFinite(rock), 'the angle of the cymbal is not finite');
        assert(stand.shift.length === 3, 'the stand shift does not have 3 coordinates');

        const [x = 0, y = 0, z = 0] = KIT.ride.top;
        const place = hold_place([x, y, z], stand);
        this.drummer.cast.pin('ride', tilt(rock, 0, rock * 0.4), [x, y, z], place);
    }

    private read_beat(): number {
        assert(this.beat >= 0, 'the beat is negative');
        assert(this.waited >= 0, 'the wait time is negative');

        return this.beat + this.waited / BEAT;
    }

    private read_hands(): number {
        const time = this.clock - START_AT;

        if (time < 0) return smooth(-1.1, -0.35, time);

        const long = at(TUNES, 0).beats * BEAT;
        const spot = time % long;
        const lowered = smooth(1.75, 2.45, spot) * (1 - smooth(long - 1.1, long - 0.35, spot));
        const hands = 1 - lowered;
        assert(hands >= 0, 'the lift of the hands is negative');

        return hands;
    }

    private read_look(): number {
        const next = PROPS.findIndex((_, index) => at(this.placed, index) < 1);

        if (next < 0) return 0;

        const { away, foot } = at(PROPS, next);
        const shift = (1 - at(this.placed, next)) ** 3;

        return clamp((foot[0] + away[0] * shift - SEAT_ASIDE) * 5, -34, 40);
    }

    private read_rock(tune: Tune, name: keyof typeof ROCKS): number {
        assert(tune.beats > 0, 'the number of beats is not positive');
        assert(name.length > 0, 'the cymbal name is empty');

        if (!this.is_played()) return 0;

        const round = tune.beats + tune.rests;
        const rock = ROCKS[name] * read_rock(read_struck(tune, name), this.read_beat(), round);
        assert(Number.isFinite(rock), 'the angle of the cymbal is not finite');

        return rock;
    }

    private show({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const { cast } = this.drummer;
        const tune = at(TUNES, this.step);
        const dim = mix(0.34, 1, this.lit);

        for (const [index, { away, name }] of PROPS.entries()) {
            const share = at(this.placed, index);
            const near = away[2] < 0 ? smooth(0.05, 0.75, share) : 1;
            const beats = name === 'kick' ? tune.kick : tune.hats;
            const known = name === 'kick' || name === 'hats';
            const struck = known ? beats : read_struck(tune, name as Place);
            const flash = this.read_flash(struck, tune);
            const light = near * dim * (0.80 + flash * 0.75);
            cast.level(name, { light, swing: flash * 0.2 });

            if (name === 'kick') this.sign.level('title', { light: dim * (0.9 + flash * 0.4) });

            if (name === 'ride') cast.level('stem_ride', { light: near * dim * 0.8 });
        }

        const tom = this.read_flash(read_struck(tune, 'tom'), tune);
        cast.level('tom', { light: dim * (0.80 + tom * 0.75), swing: tom * 0.2 });
        cast.level('stem_crash', { light: mix(1.15, 0.8, this.lit) });
        cast.level('stem_hats', { light: 0.8 * dim });
        this.sign.level('title', { grown: smooth(0.8, 3.0, started) });

        for (const group of ['player', 'sticks', 'stool']) {
            cast.level(group, {
                grown: smooth(1.6, 5.0, started),
                light: mix(0.72, 1, this.lit),
            });
        }
    }

    private read_flash(beats: readonly number[], tune: Tune): number {
        assert(beats.every((beat) => beat >= 0), 'a beat is negative');
        assert(tune.beats > 0, 'the number of beats is not positive');

        if (!this.is_played()) return 0;

        const late = read_late(beats, this.read_beat(), tune.beats + tune.rests) * BEAT;
        const flash = Math.exp(-6 * late);
        assert(flash <= 1, 'the flash level is greater than 1');

        return flash;
    }
}
