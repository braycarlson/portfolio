import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    cross,
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { rotate, tilt, type Basis } from '../engine/basis';
import { Figure, type Arm, type Curl, type Held } from '../engine/figure';
import { read_pluck, read_stop, STRINGS, type Stopped, type Stroke } from './fingerboard';
import { read_hands, read_hit, type Music } from './music';
import { read_line, type Part, type Reading } from './score';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './bassist.bin?url';
import layout from './bassist.json';

const LEAN = 27 * Math.PI / 180;
const LIFTED = 11;
const NECK_STOP = 2;
const PIN: Vector = Object.freeze([0.62, 0, 4.45] as const);
const PLUCKS = 1;
const REST_HIGH = 0.22;
const SHAKEN_FROM = 0.8;
const SHIFT_SECONDS = 0.15;

interface Bass {
    readonly place: Vector;
    readonly turned: Basis;
}

export class Bassist {
    public readonly cast: Cast;
    public readonly figure: Figure;

    public constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast of the bassist has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Bassist> {
        assert(library !== null, 'the library is null');

        return new Bassist(await library.load(layout, address));
    }

    public play(music: Music, { line, time }: Part<Stopped>): void {
        assert(music.beat >= 0, 'the beat is negative');
        assert(music.energy <= 1, 'the energy is greater than 1');
        assert(line.items.length > 0, 'the line has no items');
        assert(Number.isFinite(time), 'the time is not finite');

        const { beat, energy } = music;
        const hands = read_hands(energy);
        const reading = read_line(line, time);
        const breath = Math.sin(music.time * 1.3) * 0.6;
        const sway = Math.sin(beat * Math.PI / 4) * energy;
        const stroke = read_pluck(reading);
        const pull = stroke.pulled * hands;
        const nod = (0.5 - 0.5 * Math.cos(beat * Math.PI * 2)) * energy;
        const tap = Math.max(0, Math.sin(Math.PI * smooth(0.55, 1, beat % 1))) * 13 * energy;
        const bass = read_bass(sway);
        this.cast.move('bass', bass.turned, bass.place);

        const [, high] = this.figure.rest('Hips');
        const [, low] = this.figure.rest('LeftFoot');

        this.figure.pose({
            arms: {
                Left: this.read_neck(bass, reading, hands),
                Right: this.pluck(bass, stroke, hands),
            },
            chest: [
                tilt(5 + breath, 5, -1.2 * sway - 1),
                tilt(6, 5 + sway, -sway - 1),
                tilt(6 + 0.8 * nod, 6, -0.6 * sway),
            ],
            head: [
                tilt(3 + 2.5 * nod, -1, -2),
                tilt(2 + 2 * nod, 0, -3),
                tilt(1 + 2.5 * nod + 2 * sway, 1 + 2 * sway, -5 + 1.5 * sway),
            ],
            hips: tilt(2, -7 + 1.5 * sway, 1.6 * sway),
            legs: {
                Left: { ankle: [1.05, low, 0.55], pole: [0.32, 0, 1], toes: 0, yaw: 24 },
                Right: { ankle: [-1.62, low, -0.55], pole: [-0.45, 0, 1], toes: tap, yaw: -34 },
            },
            place: [-0.32 + 0.16 * sway, high - 0.22 - 0.07 * nod, -0.75],
            shoulders: { Left: tilt(0, -9, 5), Right: tilt(0, 22, 5 + pull) },
        });
        this.show(music, reading);
    }

    public read_sound(): Vector {
        const { shift, turned } = this.cast.read('bass');

        return this.cast.locate(add(shift, rotate(turned, [0, 5.4, 1.4])));
    }

    private find_height(bass: Bass, held: Held, { finger, place, stop }: Stopped): number {
        assert(is_vector(bass.place), 'the position of the bass is not a valid vector');
        assert(is_vector(held.place), 'the position of the hand is not a valid vector');
        assert(finger >= 0, 'the finger index is negative');
        assert(place >= 0, 'the hand position on the neck is negative');
        assert(stop >= 0, 'the stop position on the string is negative');

        const pressed = finger === 0 ? place : stop;
        const goal = on_bass(bass, [0, read_stop(pressed), 0]);
        const there = this.figure.point('Left', held, Math.max(1, finger), goal);

        return dot(subtract(there, held.place), at(bass.turned, 1));
    }

    private pluck(bass: Bass, { goal, pulled }: Stroke, hands: number): Arm {
        assert(is_vector(bass.place), 'the position of the bass is not a valid vector');
        assert(is_vector(goal), 'the goal of the finger is not a valid vector');
        assert(pulled >= 0, 'the pull of the string is negative');
        assert(hands >= 0, 'the blend weight of the hands is negative');

        const pull = pulled * hands;
        const [x, y, z] = goal;
        const spot = on_bass(bass, [x, y, z + REST_HIGH * (1 - hands)]);
        const hand = {
            curls: [
                [8, 22, 14, 0],
                [26 + 18 * pull, 34, 18, 0],
                [32 + 14 * pull, 38, 20, 0],
                [54, 66, 36, 0],
                [58, 70, 38, 0],
            ],
            palm: rotate(bass.turned, normalize([-0.10, -0.25, -1])),
            spread: 3,
            way: rotate(bass.turned, normalize([0.80, -0.56, -0.12 - 0.1 * pull])),
        } as const;

        return {
            ...hand,
            place: this.figure.point('Right', hand, PLUCKS, spot),
            pole: [-0.9, -0.25, -0.25],
            thumb: [24, -14],
        };
    }

    private read_neck(bass: Bass, reading: Reading<Stopped>, hands: number): Arm {
        assert(is_vector(bass.place), 'the position of the bass is not a valid vector');
        assert(reading.soon >= 0, 'the time until the next note is negative');
        assert(hands >= 0, 'the blend weight of the hands is negative');

        const { last, late, next, rested, soon } = reading;
        const free = last.finger === 0 ? 2.4 : 1;
        const lead = Math.min(SHIFT_SECONDS * free, (late + soon) * 0.6);
        const moved = smooth(-lead, -lead * 0.1, -soon);
        const held = this.figure.hold('Left', this.cast.read_grip('neck'), {
            inward: rotate(bass.turned, normalize([-0.98, 0, -0.12])),
            place: on_bass(bass, [0, read_stop(NECK_STOP), 0.14]),
            way: rotate(bass.turned, [0, -1, 0]),
        });
        const shaken = last.long > SHAKEN_FROM ? smooth(0.3, 0.6, late) * Math.exp(-rested * 8) : 0;
        const shake = 0.05 * Math.sin(late * Math.PI * 11) * shaken;
        const high = mix(
            this.find_height(bass, held, last),
            this.find_height(bass, held, next),
            moved,
        );
        const curls = held.curls.map((curl, finger): Curl => {
            if (finger === 0) return curl;

            const [from, to] = [last, next].map((note) => finger > note.finger ? LIFTED : 0);
            const lifted = mix(from ?? 0, to ?? 0, moved) * hands;

            return [curl[0] - lifted, curl[1] - lifted, curl[2], curl[3]];
        });

        return {
            ...held,
            curls,
            place: add(held.place, scale(at(bass.turned, 1), (high + shake) * hands)),
            pole: [0.80, -0.75, -0.35],
            spread: 5,
        };
    }

    private show({ energy, grown, light }: Music, { last, late, rested }: Reading<Stopped>): void {
        assert(energy >= 0, 'the energy is negative');
        assert(grown >= 0, 'the growth is negative');
        assert(light >= 0, 'the light level is negative');
        assert(last.string < STRINGS, 'the string index is out of range');
        assert(late >= 0, 'the time since the last note is negative');
        assert(rested >= 0, 'the rest time is negative');

        const loud = last.force * read_hit(late, 1.7) * read_hit(rested, 6) * energy;
        this.cast.level('player', { grown, light });
        this.cast.level('bass', { grown, light: light * (1 + loud * 0.18) });

        for (let string = 0; string < STRINGS; string += 1) {
            const heard = string === last.string ? loud : 0;
            this.cast.level(`string_${string}`, {
                grown,
                light: light * (0.8 + heard * 1.7),
                swing: heard * 0.3,
            });
        }
    }
}

function on_bass({ place, turned }: Bass, [x, y, z]: Vector): Vector {
    assert(turned.length === 3, 'the rotation of the bass does not have 3 axes');
    assert(place.length === 3, 'the position of the bass does not have 3 coordinates');
    assert([x, y, z].every(Number.isFinite), 'a coordinate of the point is not finite');

    const { size } = layout.bass;

    return add(place, rotate(turned, scale([x, y, z], size)));
}

function read_bass(sway: number): Bass {
    assert(Number.isFinite(sway), 'the sway of the bass is not finite');

    const { pin, size } = layout.bass;
    const up = normalize([0.125 + 0.010 * sway, 1, -0.150]);
    const ahead: Vector = [-Math.sin(LEAN), 0, Math.cos(LEAN)];
    const front = normalize(subtract(ahead, scale(up, dot(ahead, up))));
    const turned: Basis = [cross(up, front), up, front];
    const place = subtract(PIN, rotate(turned, [0, -pin, -size]));
    assert(place.length === 3, 'the position of the bass does not have 3 coordinates');

    return { place, turned };
}
