import {
    add,
    at,
    dot,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { aim, BASIS_STILL, rotate, tilt, turn, type Basis } from '../engine/basis';
import { Figure, type Arm, type Curl, type Side } from '../engine/figure';
import { read_noise } from '../engine/noise';
import { ARM_IDLE, read_hit, type Bell, type Music } from './music';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import address from './saxophonist.bin?url';
import layout from './saxophonist.json';

const HORN_UP: Vector = Object.freeze([0.20, 0.96, 0.17] as const);
const HORN_WAY: Vector = Object.freeze([0.34, 0, 0.94] as const);
const KEY_EVERY = 0.17;
const MANNER_PLAIN: Manner = Object.freeze({ look: 0, reach: 0 });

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
        assert(cast.layout.rigs !== undefined, 'nobody plays the saxophone');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public static async load(library: Library, copy = 0): Promise<Saxophonist> {
        assert(library !== null, 'a player comes from the library');
        assert(copy >= 0, 'the copies are counted from zero');

        return new Saxophonist(await library.load(layout, address, copy));
    }

    public play(music: Music, { look, reach }: Manner = MANNER_PLAIN): void {
        assert(music.beat >= 0, 'the music starts at zero');
        assert(music.energy <= 1, 'nobody plays harder than hard');
        assert(Math.abs(look) < 60, 'a neck only turns so far');
        assert(reach >= 0, 'a player leans into the music, never out of it');

        const { beat, energy, time } = music;
        const sway = Math.sin(beat * Math.PI / 2) * energy;
        const dip = Math.cos(beat * Math.PI) * energy;
        const breath = Math.sin(time * 1.1);
        const stance = {
            chest: [
                tilt(-6 - breath * 1.2 - reach * 3, sway * 2, sway * 1.2),
                tilt(-6 - breath - reach * 2, sway * 1.6, sway),
                tilt(-4 - reach * 2, sway),
            ],
            head: [
                tilt(5, look * 0.3),
                tilt(5, look * 0.3, sway * 1.4),
                tilt(7 + dip * 1.4, 4 + look * 0.4, sway * 1.8),
            ],
            hips: tilt(-4, sway * 3, sway * 1.4),
            legs: {
                Left: {
                    ankle: [1.05, 0.92, 0.9],
                    pole: [0.3, 0, 1],
                    toes: Math.max(0, dip) * -10,
                    yaw: 16,
                },
                Right: { ankle: [-0.95, 0.92, -1.1], pole: [-0.3, 0, 1], toes: 0, yaw: -20 },
            },
            place: [sway * 0.22, 8.35 + dip * 0.05, 0.1],
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        } as const;
        this.figure.pose({ ...stance, arms: { Left: ARM_IDLE, Right: ARM_IDLE } });
        this.pose_horn();
        this.figure.pose({
            ...stance,
            arms: { Left: this.read_hold('Left', music), Right: this.read_hold('Right', music) },
        });
        this.show(music);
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

    private read_hold(side: Side, { energy, time }: Music): Arm {
        assert(side.length > 0, 'a hand is left or right');
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(time >= 0, 'time ran backwards');

        const { place, turned } = this.horn;
        const hand = side === 'Left' ? 1 : -1;
        const [x = 0, y = 0, z = 0] = side === 'Left' ? layout.horn.left : layout.horn.right;
        const held = this.figure.hold(side, this.cast.read_grip(side), {
            inward: rotate(turned, [0.42, 0, hand * 0.9]),
            place: add(place, rotate(turned, [x - 0.12, y, z])),
            way: rotate(turned, [0, -hand, 0]),
        });
        const curls = held.curls.map((curl, finger): Curl => {
            const slot = Math.floor(time / KEY_EVERY) + finger * 7 + (hand > 0 ? 0 : 31);
            const lifted = finger > 0 && read_noise(slot) > 0.55 ? 13 * energy : 0;

            return [curl[0] - lifted, curl[1] - lifted * 0.4, curl[2], curl[3]];
        });

        return { ...held, curls, pole: [hand * 0.95, -0.75, -0.25] };
    }

    private show({ beat, energy, grown, light }: Music): void {
        assert(beat >= 0, 'the music starts at zero');
        assert(energy >= 0, 'nobody plays less than nothing');
        assert(grown >= 0, 'paint grows from nothing');
        assert(light >= 0, 'nothing is darker than black');

        const loud = read_hit(beat % 1, 3) * energy;
        this.cast.level('player', { grown, light });
        this.cast.level('horn', { grown, light: light * (1.05 + loud * 0.15) });
    }
}
