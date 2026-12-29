import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    dot,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { aim, BASIS_STILL, rotate, tilt, turn, type Basis } from '../engine/basis';
import { Figure, type Arm, type Curl, type Side } from '../engine/figure';
import { ARM_IDLE, read_hands, type Bell, type Music } from './music';
import {
    read_air,
    read_height,
    read_line,
    read_loud,
    read_ready,
    type Part,
    type Reading,
} from './score';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './saxophonist.bin?url';
import layout from './saxophonist.json';

const CHART = Object.freeze([
    '1110 1110',
    '1110 1111',
    '1110 1100',
    '1110 1000',
    '1110 0100',
    '1110 0000',
    '1111 0000',
    '1100 0000',
    '1000 1000',
    '1000 0000',
    '0100 0000',
    '0000 0000',
] as const);

const CHART_HIGH = Object.freeze([
    '0000 0000',
    '0000 0000',
    '1110 0000',
    '1100 0000',
    '1100 1000',
    '1010 1000',
] as const);

const FINGERS = 4;
const HIGH_FROM = 72;
const HORN_UP: Vector = Object.freeze([0.20, 0.96, 0.17] as const);
const HORN_WAY: Vector = Object.freeze([0.34, 0, 0.94] as const);
const LIFTED = 15;
const LOWEST = 48;
const MANNER_PLAIN: Manner = Object.freeze({ look: 0, reach: 0 });
const PITCH_MIDDLE = 65;
const PITCH_WIDE = 9;
const PRESS_SECONDS = 0.05;
const READY_SECONDS = 0.3;

export interface Manner {
    readonly look: number;
    readonly reach: number;
}

interface Horn {
    readonly place: Vector;
    readonly turned: Basis;
}

export class Saxophonist {
    public readonly cast: Cast;
    public readonly figure: Figure;
    private horn: Horn = Object.freeze({ place: VECTOR_ZERO, turned: BASIS_STILL });

    private constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast of the saxophonist has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library, copy = 0): Promise<Saxophonist> {
        assert(library !== null, 'the library is null');
        assert(copy >= 0, 'the copy index is negative');

        return new Saxophonist(await library.load(layout, address, copy));
    }

    public play(
        music: Music,
        { line, time }: Part,
        { look, reach }: Manner = MANNER_PLAIN,
    ): void {
        assert(music.beat >= 0, 'the beat is negative');
        assert(music.energy <= 1, 'the energy is greater than 1');
        assert(line.items.length > 0, 'the line has no items');
        assert(Number.isFinite(time), 'the time is not finite');
        assert(Math.abs(look) < 60, 'the look angle is not between -60 and 60 degrees');
        assert(reach >= 0, 'the reach of the player is negative');

        const reading = read_line(line, time);
        const ready = read_ready(reading, READY_SECONDS) * read_hands(music.energy);
        const loud = read_loud(reading) * music.energy;
        const air = read_air(line, time) * ready;
        const high = (read_height(line, time) - PITCH_MIDDLE) / PITCH_WIDE * ready;
        const sway = Math.sin(music.beat * Math.PI / 2) * ready;
        const dip = Math.cos(music.beat * Math.PI) * ready;
        const breath = Math.sin(music.time * 1.1) * (1 - ready);
        const lean = 1.2 * breath + 2.4 * air + 2.6 * high;
        const stance = {
            chest: [
                tilt(-5 - lean - reach * 3, sway * 2, sway * 1.2),
                tilt(-5 - lean * 0.8 - reach * 2, sway * 1.6, sway),
                tilt(-4 - 1.4 * air - reach * 2, sway),
            ],
            head: [
                tilt(5 + air, look * 0.3),
                tilt(5 + air, look * 0.3, sway * 1.4),
                tilt(7 + dip * 1.4 - 1.6 * high, 4 + look * 0.4, sway * 1.8),
            ],
            hips: tilt(-4 - high, sway * 3, sway * 1.4),
            legs: {
                Left: {
                    ankle: [1.05, 0.92, 0.9],
                    pole: [0.3, 0, 1],
                    toes: Math.max(0, dip) * -10,
                    yaw: 16,
                },
                Right: { ankle: [-0.95, 0.92, -1.1], pole: [-0.3, 0, 1], toes: 0, yaw: -20 },
            },
            place: [sway * 0.22, 8.33 + dip * 0.05 + 0.05 * high, 0.1],
            shoulders: { Left: tilt(0, 0, 3 * air), Right: tilt(0, 0, -3 * air) },
        } as const;
        this.figure.pose({ ...stance, arms: { Left: ARM_IDLE, Right: ARM_IDLE } });
        this.pose_horn();
        const closed = read_closed(reading);
        this.figure.pose({
            ...stance,
            arms: {
                Left: this.read_hold('Left', closed, ready),
                Right: this.read_hold('Right', closed, ready),
            },
        });
        this.show(music, loud);
    }

    public read_bell(): Bell {
        const { place, turned } = this.horn;
        const { bell, out } = layout.horn;
        const spot = add(place, rotate(turned, [at(bell, 0), at(bell, 1), at(bell, 2)]));
        const way = rotate(turned, [at(out, 0), at(out, 1), at(out, 2)]);
        const from = this.cast.locate(spot);

        return { out: subtract(this.cast.locate(add(spot, way)), from), place: from };
    }

    public read_sound(): Vector {
        return this.read_bell().place;
    }

    private pose_horn(): void {
        const chest = this.cast.read('Spine1');
        const head = this.cast.read('Head');
        const [x = 0, y = 0, z = 0] = layout.mouth;
        const place = add(rotate(head.turned, [x, y, z]), head.shift);
        const up = normalize(HORN_UP);
        const way = subtract(HORN_WAY, scale(up, dot(HORN_WAY, up)));
        const turned = turn(chest.turned, aim(way, up));
        this.horn = { place, turned };
        this.cast.pin('horn', turned, [0.12, 0, 0], place);
    }

    private read_hold(side: Side, closed: readonly number[], ready: number): Arm {
        assert(side.length > 0, 'the side is empty');
        assert(closed.length === FINGERS * 2, 'the list of key states does not have 8 entries');
        assert(ready >= 0, 'the readiness of the player is negative');

        const { place, turned } = this.horn;
        const hand = side === 'Left' ? 1 : -1;
        const [x = 0, y = 0, z = 0] = side === 'Left' ? layout.horn.left : layout.horn.right;
        const held = this.figure.hold(side, this.cast.read_grip(side), {
            inward: rotate(turned, [0.42, 0, hand * 0.9]),
            place: add(place, rotate(turned, [x - 0.12, y, z])),
            way: rotate(turned, [0, -hand, 0]),
        });
        const curls = held.curls.map((curl, finger): Curl => {
            if (finger === 0) return curl;

            const slot = finger - 1 + (side === 'Left' ? 0 : FINGERS);
            const lifted = LIFTED * (1 - at(closed, slot)) * ready;

            return [curl[0] - lifted, curl[1] - lifted * 0.4, curl[2], curl[3]];
        });

        return { ...held, curls, pole: [hand * 0.95, -0.75, -0.25] };
    }

    private show({ grown, light }: Music, loud: number): void {
        assert(grown >= 0, 'the growth is negative');
        assert(light >= 0, 'the light level is negative');
        assert(loud >= 0, 'the loudness is negative');

        this.cast.level('player', { grown, light });
        this.cast.level('horn', { grown, light: light * (1.02 + loud * 0.25) });
    }
}

function find_closed(pitch: number): readonly number[] {
    assert(Number.isInteger(pitch), 'the pitch is not an integer');
    assert(pitch >= LOWEST, 'the pitch is below the range of the saxophone');

    const keys = pitch < HIGH_FROM
        ? at(CHART, (pitch - LOWEST) % CHART.length)
        : at(CHART_HIGH, pitch - HIGH_FROM);

    return [...keys].filter((key) => key !== ' ').map(Number);
}

function read_closed({ last, next, soon }: Reading): readonly number[] {
    assert(last.pitch >= LOWEST, 'the last pitch is below the range of the saxophone');
    assert(next.pitch >= LOWEST, 'the next pitch is below the range of the saxophone');
    assert(soon >= 0, 'the time until the next note is negative');

    const to = find_closed(next.pitch);
    const moved = smooth(-PRESS_SECONDS, 0, -soon);

    return find_closed(last.pitch).map((from, finger) => mix(from, at(to, finger), moved));
}
