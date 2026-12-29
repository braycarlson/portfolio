import { assert } from '@/assert';
import { clamp, mix, mix_vector } from '@/philosophy/engine/easing';
import {
    add,
    at,
    is_vector,
    scale,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { aim, BASIS_STILL, tilt, turn } from '../engine/basis';
import {
    Figure,
    mix_curls,
    swing_hand,
    type Arm,
    type Held,
    type Side,
    type Torso,
} from '../engine/figure';
import {
    BEAT,
    read_late,
    read_open,
    read_press,
    read_reach,
    read_rock,
    read_struck,
    TUNES,
    type Tune,
} from './groove';
import { KIT, PINCH, ROCKS } from './kit';
import { read_hands, read_hit, type Music } from './music';
import { HINGE, read_board, read_tread, read_weight } from './pedal';
import { hold_place, STAND_STILL, type Stand } from './stand';
import { HELD_AT, hold_stick, type Stick, type Turned } from './stick';
import { read_far, read_strike, read_stroke, type Strike } from './strikes';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './drummer.bin?url';
import layout from './drummer.json';

const CLIMB = 1.2;
const LAST = 1 - 1e-6;
const OPEN_HIGH = 0.30;
const OPEN_TILT = 2.7;
const SEAT: Vector = Object.freeze([0.7, 6.5, -4.8] as const);
const SETTLE_SHARE = 0.6;
const SETTLE_TURNS = 12;

const STILL = Object.freeze([
    'floor',
    'hats_low',
    'kick',
    'snare',
    'stem_crash',
    'stem_hats',
    'stem_ride',
    'stool',
    'tom',
] as const);

const STRUCK = Object.freeze(['crash', 'floor', 'ride', 'snare', 'tom'] as const);

export interface Manner {
    readonly hands: number;
    readonly look: number;
    readonly raised: number;
    readonly tread: number;
    readonly tune: Tune;
}

interface Pose {
    readonly bent: number;
    readonly elbow: Vector;
    readonly roll: number;
    readonly wrist: Vector;
}

export class Drummer {
    public readonly cast: Cast;
    public readonly figure: Figure;
    private open = 1;

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast of the drummer has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Drummer> {
        assert(library !== null, 'the library is null');

        return new Drummer(await library.load(layout, address));
    }

    public play(music: Music, manner = read_manner(music)): void {
        assert(music.beat >= 0, 'the beat is negative');
        assert(music.energy <= 1, 'the energy is greater than 1');
        assert(manner.hands >= 0, 'the blend weight of the hands is negative');

        const { energy, time } = music;
        const { look, tread, tune } = manner;
        const round = tune.beats + tune.rests;
        const step = music.beat % round;
        const beat = Math.min(step, tune.beats * LAST);
        const kick = read_press(tune.kick, step, round) * energy;
        const chick = read_press(tune.hats, step, round) * energy;
        const nodded = Math.min(beat, tune.nods);
        const nod = Math.cos(nodded * Math.PI * 2) * 2.4 * energy;
        const sway = Math.sin(nodded * Math.PI / 2) * 2.2 * energy;
        const breath = Math.sin(time * 1.4) * 0.7;
        const torso: Torso = {
            chest: [
                tilt(2.4 + breath, sway * 0.4, sway * 0.3),
                tilt(2, sway * 0.5, sway * 0.4),
                tilt(1.6, look * 0.16, sway * 0.3),
            ],
            head: [
                tilt(-3),
                tilt(4 + nod * 0.6, look * 0.35),
                tilt(9 + nod, look * 0.55 - 7 * energy, sway),
            ],
            hips: tilt(0, 0, sway * 0.2),
            place: add(SEAT, [0, 0.05 * kick, 0]),
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        };
        this.open = 1 - read_weight(tread) * (1 - read_open(tune, step) * energy);
        this.pose_kit(step, energy, tune);
        this.figure.bow(torso);

        this.figure.pose({
            ...torso,
            arms: {
                Left: this.hold('Left', beat, manner),
                Right: this.hold('Right', beat, manner),
            },
            legs: {
                Left: read_tread(tread, this.open, Math.max(0, -chick)),
                Right: {
                    ankle: [-1.3, 1.15, 0.0],
                    pole: [-0.5, 0.4, 1],
                    toes: 3 - kick * 9,
                    yaw: -10,
                },
            },
        });
        this.show(music, step, tune);
    }

    public place_hats(stand: Stand): void {
        assert(is_vector(stand.foot, stand.shift), 'the foot or shift of the stand is not valid');
        assert(this.open >= 0, 'the open share of the hi-hat is negative');

        const { cast, open } = this;
        const [x = 0, y = 0, z = 0] = KIT.hats.top;
        const lifted = hold_place([x, y + open * OPEN_HIGH, z], stand);
        const parted = turn(stand.lean, tilt(open * OPEN_TILT));
        const pressed = turn(stand.lean, read_board(open));
        cast.pin('hats', parted, [x, y, z], lifted);
        cast.pin('pedal_hats', pressed, HINGE, hold_place(HINGE, stand));
    }

    public read_sound(): Vector {
        return this.cast.locate([-0.6, 6.4, 6.2]);
    }

    private hold(side: Side, beat: number, { hands, raised, tune }: Manner): Arm {
        assert(side.length > 0, 'the side is empty');
        assert(beat >= 0, 'the beat is negative');
        assert(beat < tune.beats, 'the beat is out of range');
        assert(hands >= 0, 'the blend weight of the hands is negative');
        assert(hands <= 1, 'the blend weight of the hands is greater than 1');
        assert(Math.abs(raised) <= 1, 'the lift of the stick is not between -1 and 1');

        const reach = read_reach(side === 'Left' ? tune.left : tune.right, beat, tune.beats);
        const stroke = read_stroke(reach, read_far(side, reach));
        const up = side === 'Left' ? raised : 0;
        const [from, to, rest] = [
            this.settle(side, read_strike(side, reach.from.place)),
            this.settle(side, read_strike(side, reach.to.place)),
            this.settle(side, read_strike(side, 'snare')),
        ];
        const played = this.swing(side, from, to, stroke.moved);
        const pose = this.swing(side, rest, played, hands);
        const pole = subtract(pose.elbow, this.figure.where(`${side}Arm`));
        const lift = stroke.lift + up * (up > 0 ? 1 : 0.5);
        const wrist = add(pose.wrist, [0, lift * hands, 0]);
        const turned = {
            bent: pose.bent + (stroke.bent + up * 22) * hands,
            roll: pose.roll,
            tipped: (stroke.tipped + Math.max(0, up) * 10) * hands,
        };
        const { fulcrum, palm, pointed, way } = this.point(side, wrist, pole, turned);
        const name = `stick_${side}`;
        this.cast.pin(name, aim(pointed, VECTOR_UP), [HELD_AT, 0, 0], fulcrum);

        return {
            ...this.pinch(turned.tipped),
            palm,
            place: add(wrist, scale(way, this.figure.read_hand(side))),
            pole,
            way,
        };
    }

    private pinch(tipped: number): Pick<Held, 'curls' | 'spread' | 'thumb'> {
        assert(tipped >= 0, 'the tipping angle of the stick is negative');

        const { lifts } = PINCH;
        const next = lifts.findIndex((lift) => lift >= tipped);
        const last = next < 0 ? lifts.length - 1 : Math.max(1, next);
        const [low, high] = [at(lifts, last - 1), at(lifts, last)];
        assert(low < high, 'the lifts of the grips are not in ascending order');

        const from = this.cast.read_grip(`stick_${last - 1}`);
        const to = this.cast.read_grip(`stick_${last}`);
        const share = Math.min(1, (tipped - low) / (high - low));

        return {
            curls: mix_curls(from.curls, to.curls, share),
            spread: from.spread,
            thumb: from.thumb,
        };
    }

    private point(side: Side, wrist: Vector, pole: Vector, turned: Turned): Stick {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(pole, wrist), 'the pole or the wrist is not a valid vector');
        assert(turned.tipped >= 0, 'the tipping angle of the stick is negative');

        const elbow = this.figure.find_elbow(side, wrist, pole);
        const size = this.figure.read_hand(side);

        return hold_stick({ elbow, side, size, wrist }, turned, PINCH);
    }

    private settle(side: Side, { bent, elbow, long, roll, spot }: Strike): Pose {
        assert(side.length > 0, 'the side is empty');
        assert(Number.isFinite(bent), 'the bend angle of the wrist is not finite');
        assert(is_vector(elbow, spot), 'the elbow or the strike spot is not a valid vector');
        assert(long > 0, 'the length of the stick is not positive');
        assert(Number.isFinite(roll), 'the roll angle of the palm is not finite');

        const pole = subtract(elbow, this.figure.where(`${side}Arm`));
        let wrist = add(spot, [side === 'Left' ? 1.6 : -1.6, 0.6, -2.6]);

        for (let turn = 0; turn < SETTLE_TURNS; turn += 1) {
            const { fulcrum, pointed } = this.point(side, wrist, pole, { bent, roll, tipped: 0 });
            const off = subtract(spot, add(fulcrum, scale(pointed, long)));
            wrist = add(wrist, scale(off, SETTLE_SHARE));
        }

        return { bent, elbow, roll, wrist };
    }

    private swing(side: Side, from: Pose, to: Pose, share: number): Pose {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(from.wrist, to.wrist), 'a wrist position is not a valid vector');
        assert(share >= 0, 'the share is negative');
        assert(share <= 1, 'the share is greater than 1');

        const climb = clamp((to.wrist[1] - from.wrist[1]) / CLIMB, -1, 1);
        const [early, late] = [1 - (1 - share) ** 2, share ** 2];
        const across = mix(share, climb > 0 ? late : early, Math.abs(climb));
        const high = mix(share, climb > 0 ? early : late, Math.abs(climb));
        const [x, , z] = swing_hand(from.wrist, to.wrist, across, {
            out: [side === 'Left' ? 0.6 : -0.6, 0, -0.6],
            shoulder: this.figure.where(`${side}Arm`),
        });

        return {
            bent: mix(from.bent, to.bent, share),
            elbow: mix_vector(from.elbow, to.elbow, share),
            roll: mix(from.roll, to.roll, share),
            wrist: [x, mix(from.wrist[1], to.wrist[1], high), z],
        };
    }

    private pose_kit(beat: number, energy: number, tune: Tune): void {
        assert(beat >= 0, 'the beat is negative');
        assert(energy >= 0, 'the energy is negative');
        assert(tune.beats > 0, 'the number of beats is not positive');

        for (const bone of STILL) this.cast.move(bone, BASIS_STILL, VECTOR_ZERO);

        const round = tune.beats + tune.rests;
        this.place_hats(STAND_STILL);

        for (const name of ['crash', 'ride'] as const) {
            const [x = 0, y = 0, z = 0] = KIT[name].top;
            const rock = ROCKS[name] * read_rock(read_struck(tune, name), beat, round) * energy;
            this.cast.pin(name, tilt(rock, 0, rock * 0.4), [x, y, z], [x, y, z]);
        }
    }

    private show({ energy, grown, light }: Music, beat: number, tune: Tune): void {
        assert(energy >= 0, 'the energy is negative');
        assert(grown >= 0, 'the growth is negative');
        assert(light >= 0, 'the light level is negative');
        assert(beat >= 0, 'the beat is negative');
        assert(tune.beats > 0, 'the number of beats is not positive');

        const round = tune.beats + tune.rests;

        for (const name of STRUCK) {
            const late = read_late(read_struck(tune, name), beat, round) * BEAT;
            this.flash(name, light, grown, read_hit(late, 6) * energy);
        }

        for (const [name, beats] of [['kick', tune.kick], ['hats', tune.hats]] as const) {
            const late = read_late(beats, beat, round) * BEAT;
            this.flash(name, light, grown, read_hit(late, 6) * energy);
        }

        for (const name of ['player', 'stem_crash', 'stem_hats', 'stem_ride', 'sticks', 'stool']) {
            this.cast.level(name, { grown, light });
        }
    }

    private flash(name: string, light: number, grown: number, loud: number): void {
        assert(name.length > 0, 'the drum name is empty');
        assert(light >= 0, 'the light level is negative');
        assert(grown >= 0, 'the growth is negative');
        assert(loud >= 0, 'the loudness is negative');

        this.cast.level(name, { grown, light: light * (0.8 + loud * 0.75), swing: loud * 0.2 });
    }
}

function read_manner({ energy }: Music): Manner {
    assert(energy >= 0, 'the energy is negative');

    return { hands: read_hands(energy), look: 0, raised: 0, tread: 1, tune: at(TUNES, 2) };
}
