import { mix, smooth } from '@/explainers/engine/easing';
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
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { rotate, tilt, type Basis } from '../engine/basis';
import { Figure, type Arm } from '../engine/figure';
import { read_hit, type Music } from './music';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './bassist.bin?url';
import layout from './bassist.json';

const LEAN = 27 * Math.PI / 180;
const PIN: Vector = Object.freeze([0.62, 0, 4.45] as const);
const STRINGS = 4;

const NOTES = Object.freeze([
    15.5, 15.5, 14.9, 14.9, 14.2, 14.2, 14.9, 14.9,
    14.2, 13.5, 13.5, 14.2, 14.2, 14.9, 14.9, 15.5,
] as const);

const PLUCKED = Object.freeze([0, 0, 1, 1, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 1] as const);

interface Bass {
    readonly place: Vector;
    readonly turned: Basis;
}

export class Bassist {
    public readonly cast: Cast;
    public readonly figure: Figure;

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'nobody plays the bass');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Bassist> {
        assert(library !== null, 'a player comes from the library');

        return new Bassist(await library.load(layout, address));
    }

    public play(music: Music): void {
        assert(music.beat >= 0, 'the music starts at zero');
        assert(music.energy <= 1, 'nobody plays harder than hard');

        const { beat, energy, time } = music;
        const late = beat % 1;
        const breath = Math.sin(time * 1.3) * 0.6;
        const sway = Math.sin(beat * Math.PI / 4) * energy;
        const knock = read_hit(late, 5) * Math.sin(Math.min(late * 9, Math.PI)) * energy;
        const nod = (0.5 - 0.5 * Math.cos(beat * Math.PI * 2)) * energy;
        const tap = Math.max(0, Math.sin(Math.PI * smooth(0.55, 1, late))) * 13 * energy;
        const bass = read_bass(sway);
        this.cast.move('bass', bass.turned, bass.place);

        const [, high] = this.figure.rest('Hips');
        const [, low] = this.figure.rest('LeftFoot');

        this.figure.pose({
            arms: { Left: this.read_neck(bass, music), Right: read_pluck(bass, knock) },
            chest: [
                tilt(5 + breath, 1, -1.2 * sway - 1),
                tilt(6, 1 + sway, -sway - 1),
                tilt(6 + 0.8 * nod, 2, -0.6 * sway),
            ],
            head: [
                tilt(3 + 2.5 * nod, 3, -2),
                tilt(2 + 2 * nod, 4, -3),
                tilt(1 + 2.5 * nod + 2 * sway, 5 + 2 * sway, -5 + 1.5 * sway),
            ],
            hips: tilt(2, -7 + 1.5 * sway, 1.6 * sway),
            legs: {
                Left: { ankle: [1.05, low, 0.55], pole: [0.32, 0, 1], toes: 0, yaw: 24 },
                Right: { ankle: [-1.62, low, -0.55], pole: [-0.45, 0, 1], toes: tap, yaw: -34 },
            },
            place: [-0.32 + 0.16 * sway, high - 0.22 - 0.07 * nod, -0.75],
            shoulders: { Left: tilt(0, -9, 5), Right: tilt(0, 17, 5 + knock) },
        });
        this.show(music);
    }

    public read_sound(): Vector {
        const { shift, turned } = this.cast.read('bass');

        return this.cast.locate(add(shift, rotate(turned, [0, 5.4, 1.4])));
    }

    private read_neck(bass: Bass, { beat, energy }: Music): Arm {
        assert(is_vector(bass.place), 'the bass stands somewhere');
        assert(beat >= 0, 'the music starts at zero');
        assert(energy >= 0, 'nobody plays less than nothing');

        const slot = Math.floor(beat);
        const late = beat - slot;
        const now = at(NOTES, slot % NOTES.length);
        const next = at(NOTES, (slot + 1) % NOTES.length);
        const moved = smooth(0.6, 1, late);
        const shaken = smooth(0.15, 0.35, late) * smooth(-0.62, -0.42, -late);
        const shake = 0.05 * Math.sin(beat * Math.PI * 6) * shaken * energy;
        const high = mix(NOTES[0], mix(now, next, moved), energy) + shake;
        const held = this.figure.hold('Left', this.cast.read_grip('neck'), {
            inward: rotate(bass.turned, normalize([-0.98, 0, -0.12])),
            place: on_bass(bass, [0, high, 0.14]),
            way: rotate(bass.turned, [0, -1, 0]),
        });

        return { ...held, pole: [0.80, -0.75, -0.35] };
    }

    private show({ beat, energy, grown, light }: Music): void {
        assert(beat >= 0, 'the music starts at zero');
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(grown >= 0, 'paint grows from nothing');
        assert(light >= 0, 'nothing is darker than black');

        const plucked = at(PLUCKED, Math.floor(beat) % PLUCKED.length);
        const loud = read_hit(beat % 1, 2.6) * energy;
        this.cast.level('player', { grown, light });
        this.cast.level('bass', { grown, light: light * (1 + loud * 0.18) });

        for (let string = 0; string < STRINGS; string += 1) {
            const heard = string === plucked ? loud : 0;
            this.cast.level(`string_${string}`, {
                grown,
                light: light * (0.8 + heard * 1.6),
                swing: heard * 0.12,
            });
        }
    }
}

function on_bass({ place, turned }: Bass, [x, y, z]: Vector): Vector {
    assert(turned.length === 3, 'the bass leans somewhere');
    assert(place.length === 3, 'the bass stands somewhere');
    assert([x, y, z].every(Number.isFinite), 'a hand is somewhere');

    const { size } = layout.bass;

    return add(place, rotate(turned, scale([x, y, z], size)));
}

function read_bass(sway: number): Bass {
    assert(Number.isFinite(sway), 'the bass sways by an angle');

    const { pin, size } = layout.bass;
    const up = normalize([0.125 + 0.010 * sway, 1, -0.150]);
    const ahead: Vector = [-Math.sin(LEAN), 0, Math.cos(LEAN)];
    const front = normalize(subtract(ahead, scale(up, dot(ahead, up))));
    const turned: Basis = [cross(up, front), up, front];
    const place = subtract(PIN, rotate(turned, [0, -pin, -size]));
    assert(place.length === 3, 'the bass stands somewhere');

    return { place, turned };
}

function read_pluck(bass: Bass, knock: number): Arm {
    assert(bass.turned.length === 3, 'the bass leans somewhere');
    assert(Number.isFinite(knock), 'a string is pulled by a distance');

    const way = normalize([0.80, -0.56, -0.12 - 0.2 * knock]);

    return {
        curls: [
            [8, 22, 14, 0],
            [26 + 18 * knock, 34, 18, 0],
            [32 + 14 * knock, 38, 20, 0],
            [54, 66, 36, 0],
            [58, 70, 38, 0],
        ],
        palm: rotate(bass.turned, normalize([-0.10, -0.25, -1])),
        place: on_bass(bass, [-0.62 + 0.42 * knock, 9.15 - 0.10 * knock, 1.42 + 0.10 * knock]),
        pole: [-0.9, -0.25, -0.25],
        spread: 3,
        thumb: [24, -14],
        way: rotate(bass.turned, way),
    };
}
