import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { ARM_IDLE, LEG_IDLE } from '../../band/music';
import { aim, BASIS_STILL, flip, rotate, tilt, turn, type Basis } from '../../engine/basis';
import { Figure, type Arm, type Curl } from '../../engine/figure';
import type { Cast } from '../../engine/cast';
import layout from './cast.json';

export const STRIKE = 0.75;
export const LIT = 2.1;
export const LEAVE = 3.35;
export const OUT = 3.75;

const AHEAD: Vector = Object.freeze([0, 0, 1] as const);
const BACK = 0.45;
const MATCH_WAY = read_vector(layout.pinch.Left.way);
const PALM: Vector = Object.freeze([0, 1, 0] as const);
const PINCH = scale(read_vector(layout.pinch.Left.spot), layout.size);
const YAW = -80;

const CURLS_CUP: readonly Curl[] = Object.freeze([
    [2, 14, 12, 0],
    [10, 16, 12, 0],
    [12, 19, 14, 0],
    [15, 23, 16, 0],
    [19, 28, 18, 0],
]);

const CURLS_PINCH: readonly Curl[] = Object.freeze(
    layout.pinch.Left.curls.map(([a = 0, b = 0, c = 0, d = 0]): Curl => [a, b, c, d]),
);

interface Held {
    readonly palm: Vector;
    readonly place: Vector;
    readonly way: Vector;
}

const CUP: Held = Object.freeze({
    palm: Object.freeze([0.50, -0.05, 0.86] as const),
    place: Object.freeze([-1.9, -0.6, -2.7] as const),
    way: Object.freeze([-0.20, 0.96, -0.10] as const),
});
const CUP_LOW: Held = Object.freeze({
    palm: Object.freeze([0.60, 0.10, 0.80] as const),
    place: Object.freeze([2.5, -25, -5.6] as const),
    way: Object.freeze([-0.50, 0.80, 0.10] as const),
});

const MATCH_FROM: Held = Object.freeze({
    palm: Object.freeze([0.60, -0.20, -0.75] as const),
    place: Object.freeze([-4.6, -7.4, 2.4] as const),
    way: Object.freeze([-0.62, 0.70, -0.30] as const),
});
const MATCH_STRUCK: Held = Object.freeze({
    palm: Object.freeze([0.60, -0.10, -0.80] as const),
    place: Object.freeze([-1.6, -6.4, 2.6] as const),
    way: Object.freeze([-0.20, 0.95, -0.25] as const),
});
const MATCH_LIT: Held = Object.freeze({
    palm: Object.freeze([0.55, 0.05, -0.83] as const),
    place: Object.freeze([-0.35, -1.25, 0.20] as const),
    way: Object.freeze([0.26, 0.94, -0.22] as const),
});
const MATCH_AWAY: Held = Object.freeze({
    palm: Object.freeze([0.45, -0.10, -0.88] as const),
    place: Object.freeze([-3.8, -4.6, 3.2] as const),
    way: Object.freeze([-0.30, 0.92, -0.20] as const),
});
const MATCH_LOW: Held = Object.freeze({
    palm: Object.freeze([0.60, 0, -0.80] as const),
    place: Object.freeze([1.5, -27, 5.4] as const),
    way: Object.freeze([-0.60, 0.70, 0] as const),
});

export class Smoker {
    private readonly cast: Cast;
    private readonly figure: Figure;
    private tip: Vector;

    constructor(cast: Cast) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');

        this.cast = cast;
        this.figure = new Figure(cast);
        this.tip = VECTOR_ZERO;
        this.pose(0, 0);
        this.tip = cast.read_spot('ember');
    }

    public pose(started: number, time: number): void {
        assert(started >= 0, 'the scene time is negative');
        assert(time >= 0, 'the time is negative');

        const { cast, figure } = this;
        const bow = 1 - smooth(LEAVE, LEAVE + 1.8, started);
        const breath = Math.sin(time * 1.1);
        const nod = Math.sin(time * 0.52);
        figure.put([14, 0, 0], YAW);
        figure.pose({
            arms: { Left: this.read_match(started), Right: this.read_cup(started) },
            chest: [tilt(1 + bow * 2), tilt(1 + bow * 2 + breath * 0.3), tilt(1 + bow * 2)],
            head: [
                tilt(mix(-3, 3, bow)),
                tilt(mix(-3, 3, bow)),
                tilt(mix(-4, 3, bow) + nod * 0.9),
            ],
            hips: BASIS_STILL,
            legs: { Left: LEG_IDLE, Right: LEG_IDLE },
            place: figure.rest('Hips'),
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
        this.tip = cast.read_spot('ember');
    }

    private read_cup(started: number): Arm {
        assert(started >= 0, 'the scene time is negative');

        const { figure, tip } = this;
        const raised = smooth(STRIKE + 0.1, LIT - 0.2, started);
        const share = raised * (1 - smooth(LEAVE + 0.2, LEAVE + 1.2, started));
        const { palm, place, way } = mix_held(CUP_LOW, CUP, share);

        return {
            ...ARM_IDLE,
            curls: CURLS_CUP,
            palm: figure.toward(palm),
            place: figure.near(add(tip, place)),
            pole: figure.toward([0.5, -1, -0.5]),
            thumb: [30, 12],
            way: figure.toward(way),
        };
    }

    private read_match(started: number): Arm {
        assert(started >= 0, 'the scene time is negative');

        const { figure, tip } = this;
        const { palm, place, way } = read_move(started);
        const head = add(tip, place);
        const stick = normalize(way);
        const held = turn(aim(stick, palm), flip(aim(MATCH_WAY, PALM)));
        const pinched = subtract(head, scale(stick, layout.match - BACK));
        this.cast.pin('match', read_stick(stick), [0, layout.match, 0], head);

        return {
            curls: CURLS_PINCH,
            palm: figure.toward(rotate(held, PALM)),
            place: figure.near(subtract(pinched, rotate(held, PINCH))),
            pole: figure.toward([0.4, -1, 0.7]),
            spread: 0,
            thumb: [at(layout.pinch.Left.thumb, 0), at(layout.pinch.Left.thumb, 1)],
            way: figure.toward(rotate(held, [1, 0, 0])),
        };
    }
}

function mix_held(from: Held, to: Held, share: number): Held {
    assert(from.place.length === 3, 'the start position does not have 3 coordinates');
    assert(to.place.length === 3, 'the end position does not have 3 coordinates');
    assert(share >= 0, 'the share is negative');

    return {
        palm: mix_vector(from.palm, to.palm, share),
        place: mix_vector(from.place, to.place, share),
        way: mix_vector(from.way, to.way, share),
    };
}

function read_move(started: number): Held {
    assert(started >= 0, 'the scene time is negative');

    const struck = mix_held(
        MATCH_FROM,
        MATCH_STRUCK,
        smooth(STRIKE - 0.16, STRIKE + 0.06, started),
    );

    const lit = mix_held(struck, MATCH_LIT, smooth(STRIKE + 0.25, LIT, started));
    const away = mix_held(lit, MATCH_AWAY, smooth(LEAVE, LEAVE + 0.3, started));
    const calm = smooth(OUT, OUT + 0.2, started);
    const shaken = smooth(LEAVE + 0.12, LEAVE + 0.25, started) * (1 - calm);
    const shake = Math.sin((started - LEAVE) * 42) * shaken;
    const low = mix_held(away, MATCH_LOW, smooth(OUT + 0.05, OUT + 0.9, started));

    return {
        ...low,
        place: add(low.place, [shake * 1.1, shake * 0.4, 0]),
        way: add(low.way, [shake * 0.7, 0, 0]),
    };
}

function read_stick(way: Vector): Basis {
    assert(way.length === 3, 'the match direction does not have 3 coordinates');

    const [along, front, side] = aim(way, way[2] > 0.99 ? VECTOR_UP : AHEAD);

    return [side, along, front];
}

function read_vector([x = 0, y = 0, z = 0]: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the position is not finite');

    return [x, y, z];
}
