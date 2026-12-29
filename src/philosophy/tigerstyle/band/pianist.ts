import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import type { Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL, tilt } from '../engine/basis';
import { Figure } from '../engine/figure';
import { reach_keys, read_reach, type Chord, type Hands } from './keyboard';
import { read_hit, type Music } from './music';
import { read_line, type Line } from './score';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './pianist.bin?url';
import layout from './pianist.json';

const KEY_TOP = 7.30;
const PARTS = Object.freeze(['bench', 'case', 'keys', 'legs', 'lid', 'player'] as const);
const STRONG = 0.65;

export interface Duet {
    readonly hands: Hands;
    readonly time: number;
}

export class Pianist {
    public readonly cast: Cast;
    public readonly figure: Figure;

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast of the pianist has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library): Promise<Pianist> {
        assert(library !== null, 'the library is null');

        return new Pianist(await library.load(layout, address));
    }

    public play(music: Music, { hands, time }: Duet): void {
        assert(music.beat >= 0, 'the beat is negative');
        assert(music.energy <= 1, 'the energy is greater than 1');
        assert(hands.Left.every === hands.Right.every, 'the loop lengths of the hands differ');
        assert(Number.isFinite(time), 'the time is not finite');

        const { beat, energy } = music;
        const [left, right] = [
            read_reach('Left', { line: hands.Left, time }, energy),
            read_reach('Right', { line: hands.Right, time }, energy),
        ];
        const { late, rested } = read_line(hands.Left, time);
        const struck = read_hit(late, 2.2) * read_hit(rested, 3) * energy;
        const push = (read_push(hands.Left, time) + read_push(hands.Right, time) * 0.6) * energy;
        const raised = left.high + right.high * 0.6;
        const breath = Math.sin(music.time * 1.2) * 0.7;
        const nod = Math.cos(beat * Math.PI * 2) * 1.2 * energy + push * 7 - raised * 2;
        const slow = Math.sin(beat * Math.PI / 4) * energy;
        const rear = read_strong(hands.Right, time) * 11 * energy;
        const side = clamp(left.across + right.across - 1, -2, 2) * 0.6 * energy;
        const tap = Math.max(0, Math.sin(beat * Math.PI * 2)) * 12 * energy;
        this.cast.move('world', BASIS_STILL, [0, 0, 0]);

        this.figure.pose({
            arms: {
                Left: reach_keys(this.figure, 'Left', { ...left, top: KEY_TOP }),
                Right: reach_keys(this.figure, 'Right', { ...right, top: KEY_TOP }),
            },
            chest: [
                tilt(5 + breath - rear * 0.6 + push * 2 - raised, 0, slow * 1.4 - side * 0.5),
                tilt(6 - rear * 0.5 + push * 2 - raised, slow * 2 + side, slow - side * 0.5),
                tilt(7 + nod * 0.4, side, slow),
            ],
            head: [
                tilt(8 - rear * 0.4),
                tilt(8 + nod * 0.6, slow * 3 + side * 2),
                tilt(10 + nod - rear, slow * 4 + side * 3, -slow * 2),
            ],
            hips: tilt(-2 + slow, 0, slow),
            legs: {
                Left: { ankle: [1.05, 0.98, 2.0], pole: [0.25, 0.7, 1], toes: 0, yaw: 10 },
                Right: { ankle: [-0.85, 1.05, 3.3], pole: [-0.2, 0.7, 1], toes: tap, yaw: -4 },
            },
            place: [0, 5.32, -2.4],
            shoulders: {
                Left: tilt(0, 0, left.high * 5),
                Right: tilt(0, 0, right.high * -5),
            },
        });
        this.show(music, struck);
    }

    public read_sound(): Vector {
        return this.cast.locate([-2.6, 11.4, 8.2]);
    }

    private show({ grown, light }: Music, struck: number): void {
        assert(grown >= 0, 'the growth is negative');
        assert(light >= 0, 'the light level is negative');
        assert(struck >= 0, 'the strength of the strike is negative');

        for (const part of PARTS) this.cast.level(part, { even: 0, grown, light });

        this.cast.level('shine', { grown, light: light * (0.34 + struck * 0.5) });
    }
}

function read_push(line: Line<Chord>, time: number): number {
    assert(line.items.length > 0, 'the line has no items');
    assert(Number.isFinite(time), 'the time is not finite');

    const { last, late, next, soon } = read_line(line, time);
    const before = smooth(-0.08, 0, -soon) * next.force;
    const after = read_hit(late, 5) * last.force;

    return Math.max(before, after);
}

function read_strong({ every, items }: Line<Chord>, time: number): number {
    assert(every >= 0, 'the loop length is negative');
    assert(items.length > 0, 'the list of items is empty');
    assert(Number.isFinite(time), 'the time is not finite');

    let most = 0;

    for (const { force, from } of items) {
        if (force < STRONG) continue;

        const apart = time - from;
        const late = every > 0 ? apart - Math.round(apart / every) * every : apart;
        most = Math.max(most, smooth(-0.55, 0, late) * (1 - smooth(0.2, 1, late)));
    }

    assert(most <= 1, 'the strength of the chord is greater than 1');

    return most;
}
