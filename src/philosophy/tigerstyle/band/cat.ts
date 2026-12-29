import { assert } from '@/assert';
import { ease, mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { add, normalize, subtract, type Pair, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, tilt } from '../engine/basis';
import type { Cast } from '../engine/cast';
import type { Ink } from '../engine/ink';

const DARK = 6;
const FACING: Vector = Object.freeze([0, 0.1, 1] as const);
const NECK: Vector = Object.freeze([0, 2.378, 0.116] as const);
const RIM = 3;
const TAIL_LONG = 3.5;

export interface Tail {
    readonly curled: number;
    readonly hangs: number;
    readonly light: number;
}

export class Cat {
    private readonly cast: Cast;
    private readonly tail: Ink;
    private looks: Pair = Object.freeze([0, 0] as const);

    constructor(cast: Cast, tail: Ink) {
        assert(cast.layout.bones.includes('cat'), 'the cast has no bone called cat');
        assert(tail !== null, 'the ink of the tail is null');

        this.cast = cast;
        this.tail = tail;
    }

    public get inks(): readonly Ink[] {
        return [this.tail];
    }

    public blink(time: number): number {
        assert(time >= 0, 'the time is negative');

        const late = time % 3.7;
        const shut = Math.exp(-(((late - 3.2) / 0.07) ** 2));
        const open = 1 - shut;
        assert(open >= 0, 'the open share of the eyes is negative');

        this.cast.level('eyes', { wide: open });
        this.cast.level('pupils', { wide: open });

        return open;
    }

    public sit(place: Vector, looks_at: Vector, spent: number): void {
        assert(place.length === 3, 'the position of the cat does not have 3 coordinates');
        assert(looks_at.length === 3, 'the gaze target does not have 3 coordinates');
        assert(spent >= 0, 'the elapsed time is negative');

        const { cast } = this;
        const neck = add(place, NECK);
        const [x, y, z] = normalize(subtract(looks_at, neck));
        const yaw = clamp_angle(Math.atan2(x, Math.max(0.2, z)) * 180 / Math.PI, 44);
        const pitch = clamp_angle(-Math.asin(y) * 180 / Math.PI, 26);
        this.looks = [ease(this.looks[0], yaw, 5, spent), ease(this.looks[1], pitch, 5, spent)];
        const turned = tilt(this.looks[1], this.looks[0], -this.looks[0] * 0.12);
        cast.move('cat', BASIS_STILL, place);
        cast.move('cat_head', turned, subtract(neck, rotate(turned, NECK)));
    }

    public swing(time: number, { curled, hangs, light }: Tail): void {
        assert(time >= 0, 'the time is negative');
        assert(curled >= 0, 'the curl of the tail is negative');
        assert(hangs >= 0, 'the blend weight of the hanging pose is negative');
        assert(light >= 0, 'the light level is negative');

        const { cast, tail } = this;
        const [x, y, z] = cast.read_spot('tail');

        function path(share: number): Vector {
            assert(share >= 0, 'the share along the tail is negative');

            const down = smooth(0.12, 1, share);
            const swing = Math.sin(time * 1.9 - share * 2.6) * 0.75 * share * share;
            const curl = Math.max(0, share - 0.72) * 2.6;

            const hung: Vector = [
                x + 0.5 * Math.sin(share * 2.4) + swing + curl,
                y - down * TAIL_LONG * mix(1, 0.4, curled) + curl * curl * 1.5,
                z + 0.72 * smooth(0, 0.3, share),
            ];
            const laid: Vector = [
                x + 2.7 * Math.sin(share * 1.5),
                y - 0.12 * down + (0.9 + swing) * smooth(0.5, 1, share) ** 1.6,
                z + 0.5 * Math.sin(share * 3.1),
            ];

            return mix_vector(laid, hung, hangs);
        }

        tail.clear();
        tail.lay({ facing: FACING, group: 0, seed: 0.3, tone: DARK, width: 0.52 }, path);
        tail.lay({ facing: FACING, group: 0, seed: 0.6, tone: RIM, width: 0.13 }, (share) => (
            add(path(share), [0.17, 0, 0.04])
        ));
        tail.level('tail', { light });
    }
}

function clamp_angle(angle: number, most: number): number {
    assert(Number.isFinite(angle), 'the angle is not finite');
    assert(most > 0, 'the angle limit is not positive');

    const turned = Math.max(-most, Math.min(most, angle));
    assert(Math.abs(turned) <= most, 'the clamped angle exceeds the limit');

    return turned;
}
