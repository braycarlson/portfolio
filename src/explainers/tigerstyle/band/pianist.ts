import { mix, smooth } from '@/explainers/engine/easing';
import { at, normalize, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BASIS_STILL, tilt } from '../engine/basis';
import { Figure, type Arm, type Curl, type Side } from '../engine/figure';
import { read_hit, type Music } from './music';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './pianist.bin?url';
import layout from './pianist.json';

const KEY_TOP = 7.30;
const LOOP = 16;
const PARTS = Object.freeze(['bench', 'case', 'keys', 'legs', 'lid', 'player'] as const);

interface Chord {
    readonly beat: number;
    readonly high: number;
    readonly key: number;
}

function play(...chords: readonly (readonly [number, number, number])[]): readonly Chord[] {
    assert(chords.length > 0, 'there is nothing to play');

    return Object.freeze(chords.map(([beat, key, high]) => Object.freeze({ beat, high, key })));
}

const LEFT = play(
    [0, 2.6, 0.7], [1.66, 2.4, 0.5], [4, 3.0, 0.7], [5.66, 2.8, 0.5],
    [8, 2.2, 0.8], [9.66, 2.5, 0.5], [12, 3.2, 1.2], [13.66, 2.9, 0.6],
);
const RIGHT = play(
    [0.66, -1.4, 0.4], [1, -1.6, 0.3], [2, -2.0, 0.5], [2.66, -2.3, 0.3], [3, -2.0, 0.3],
    [4.66, -1.5, 0.5], [5, -1.8, 0.3], [6, -2.6, 0.6], [7, -3.2, 0.5], [7.66, -2.9, 0.3],
    [8.66, -2.2, 0.5], [9, -1.9, 0.3], [10, -1.5, 0.5], [10.66, -1.2, 0.3], [11, -1.5, 0.3],
    [12, -2.4, 2.1], [13, -2.6, 0.5], [14, -3.4, 1.0], [14.66, -3.1, 0.3], [15.33, -2.2, 0.4],
);

interface Reach {
    readonly high: number;
    readonly key: number;
    readonly late: number;
}

export class Pianist {
    public readonly cast: Cast;
    public readonly figure: Figure;

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'nobody plays the piano');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Pianist> {
        assert(library !== null, 'a player comes from the library');

        return new Pianist(await library.load(layout, address));
    }

    public play(music: Music): void {
        assert(music.beat >= 0, 'the music starts at zero');
        assert(music.energy <= 1, 'nobody plays harder than hard');

        const { beat, energy, time } = music;
        const breath = Math.sin(time * 1.2) * 0.7;
        const nod = Math.cos(beat * Math.PI * 2) * 2.6 * energy;
        const slow = Math.sin(beat * Math.PI / 4) * energy;
        const reared = smooth(10.9, 12, beat % LOOP) * smooth(-14, -12.4, -(beat % LOOP));
        const rear = reared * 11 * energy;
        const tap = Math.max(0, Math.sin(beat * Math.PI * 2)) * 12 * energy;
        this.cast.move('world', BASIS_STILL, [0, 0, 0]);

        this.figure.pose({
            arms: {
                Left: read_arm('Left', read_reach(LEFT, beat), energy),
                Right: read_arm('Right', read_reach(RIGHT, beat), energy),
            },
            chest: [
                tilt(9 + breath - rear * 0.6, 0, slow * 1.4),
                tilt(11 - rear * 0.5, slow * 2, slow),
                tilt(11 + nod * 0.4, 0, slow),
            ],
            head: [
                tilt(8 - rear * 0.4),
                tilt(8 + nod * 0.6, slow * 3),
                tilt(10 + nod - rear, slow * 4, -slow * 2),
            ],
            hips: tilt(-2 + slow, 0, slow),
            legs: {
                Left: { ankle: [1.05, 0.98, 2.0], pole: [0.25, 0.7, 1], toes: 0, yaw: 10 },
                Right: { ankle: [-0.85, 1.05, 3.3], pole: [-0.2, 0.7, 1], toes: tap, yaw: -4 },
            },
            place: [0, 5.32, -2.15],
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
        this.show(music);
    }

    public read_sound(): Vector {
        return this.cast.locate([-2.6, 11.4, 8.2]);
    }

    private show({ beat, energy, grown, light }: Music): void {
        assert(beat >= 0, 'the music starts at zero');
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(grown >= 0, 'paint grows from nothing');
        assert(light >= 0, 'nothing is darker than black');

        const struck = read_hit(read_reach(LEFT, beat).late, 2.2) * energy;

        for (const part of PARTS) this.cast.level(part, { even: 0, grown, light });

        this.cast.level('shine', { grown, light: light * (0.34 + struck * 0.5) });
    }
}

function read_arm(side: Side, { high, key, late }: Reach, energy: number): Arm {
    assert(side.length > 0, 'a hand is left or right');
    assert(high >= 0, 'a hand lifts off the keys');
    assert(Number.isFinite(key), 'a hand is over some keys');
    assert(late >= 0, 'a hand comes down before it plays');
    assert(energy >= 0, 'nobody plays less than nothing');

    const hand = side === 'Left' ? 1 : -1;
    const lift = high * energy;
    const pressed = read_hit(late, 5) * energy;
    const curls = Array.from({ length: 5 }, (_, finger): Curl => {
        const down = pressed * (finger % 2 === 0 ? 16 : 5);

        return finger === 0
            ? [10 + down * 0.4, 16, 10, 0]
            : [16 + down, 44 - down * 0.5, 26, 0];
    });

    return {
        curls,
        palm: normalize([hand * -0.10, -1, 0.10 + lift * 0.12]),
        place: [mix(hand * 2.2, key, energy), KEY_TOP + 0.66 + lift, 2.90 - lift * 0.35],
        pole: [hand, -0.75, -0.1],
        spread: 7,
        thumb: [16, -6],
        way: normalize([hand * -0.05, 0.05 - lift * 0.30, 1]),
    };
}

function read_reach(chords: readonly Chord[], beat: number): Reach {
    assert(chords.length > 1, 'a hand plays more than one chord');
    assert(beat >= 0, 'the music starts at zero');

    const spot = beat % LOOP;
    const passed = chords.filter((chord) => chord.beat <= spot).length;
    const from = at(chords, (passed + chords.length - 1) % chords.length);
    const to = at(chords, passed % chords.length);
    const gap = (to.beat - from.beat + LOOP) % LOOP || LOOP;
    const late = (spot - from.beat + LOOP) % LOOP;
    const share = late / gap;
    const moved = smooth(0.30, 0.94, share);
    const arch = Math.sin(Math.PI * smooth(0.28, 1, share)) ** 1.2;

    return { high: Math.max(0, arch) * to.high, key: mix(from.key, to.key, moved), late };
}
