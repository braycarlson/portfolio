import { assert } from '@/assert';
import { bob, clamp, ease, mix_vector, smooth, type Sprung } from '@/philosophy/engine/easing';
import {
    add,
    distance,
    is_vector,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { ARM_IDLE } from '../../band/music';
import { BASIS_STILL, rotate, spin, tilt } from '../../engine/basis';
import { Figure, type Arm, type Curl, type Side, type Stance } from '../../engine/figure';
import type { Cast } from '../../engine/cast';
import type { Floor } from './travel';

export const BEAT_LONG = 0.62;

const APART = 2.18;
const ASIDE = 0.34;
const ASTRIDE = 0.35;
const PALM_DEEP = 0.26;
const REST = 1.375;
const SKIRT_SWING = 1.3;
const STEP_HIGH = 0.2;
const SWING = 0.75;
const UP: Vector = Object.freeze([0, 1, 0] as const);

const CURLS_FLAT: readonly Curl[] = Object.freeze([
    [2, 4, 2, 0],
    [3, 4, 3, 0],
    [3, 5, 3, 0],
    [4, 5, 4, 0],
    [5, 6, 4, 0],
]);
const CURLS_CLASP: readonly Curl[] = Object.freeze([
    [14, 18, 14, 0],
    [30, 34, 20, 0],
    [34, 36, 20, 0],
    [36, 38, 22, 0],
    [38, 40, 24, 0],
]);

const HAND_BACK: Embrace = Object.freeze({
    curls: CURLS_FLAT,
    palm: [0.22, 0.32, -0.92],
    pole: [-1, -0.5, 0.1],
    spread: 4,
    thumb: [-26, -14],
    way: [0.94, 0.2, 0.36],
} as const);

const HAND_LEAD: Arm = Object.freeze({
    curls: CURLS_CLASP,
    palm: [-0.35, 0.1, 0.93],
    place: [5.0, 13.75, 1.98],
    pole: [0.5, -1, -0.4],
    spread: 2,
    thumb: [14, -8],
    way: [0.42, 0.86, 0.28],
} as const);

const HAND_FOLLOW: Arm = Object.freeze({
    curls: CURLS_CLASP,
    palm: [0.35, -0.15, 0.92],
    place: [-5.5, 13.9, 1.96],
    pole: [-0.5, -1, -0.4],
    spread: 2,
    thumb: [14, -8],
    way: [-0.36, 0.9, 0.24],
} as const);

const HAND_SHOULDER: Embrace = Object.freeze({
    curls: CURLS_FLAT,
    palm: [-0.2, -0.95, -0.2],
    pole: [1, -0.45, 0],
    spread: 4,
    thumb: [-22, -10],
    way: [-0.06, -0.1, 0.99],
} as const);

type Embrace = Omit<Arm, 'place'>;

type Read = (ahead: number) => Floor;

interface Step {
    readonly from: Floor;
    readonly to: Floor;
}

interface Part {
    readonly ankle: number;
    readonly arch: Vector;
    readonly arms: Readonly<Record<Side, Arm>>;
    readonly back: number;
    readonly facing: number;
    readonly first: Side;
    readonly hips: number;
    readonly look: Vector;
    readonly shift: Vector;
    readonly toes: number;
}

const LEAD: Part = Object.freeze({
    ankle: 0.92,
    arch: [1, 1, 0],
    arms: { Left: HAND_LEAD, Right: ARM_IDLE },
    back: -0.65,
    facing: 0,
    first: 'Left',
    hips: 9.42,
    look: [7, 12, 4],
    shift: [ASIDE, 0, -APART],
    toes: 0,
} as const);

const FOLLOW: Part = Object.freeze({
    ankle: 1.28,
    arch: [-1, -2, -2],
    arms: { Left: ARM_IDLE, Right: HAND_FOLLOW },
    back: -0.63,
    facing: 180,
    first: 'Right',
    hips: 9.06,
    look: [-4, 14, -8],
    shift: [-ASIDE, 0, APART],
    toes: -27,
} as const);

export class Couple {
    public readonly cast: Cast;
    private readonly follow: Figure;
    private readonly lead: Figure;
    private beat = 0;
    private moves: readonly [Step, Step];
    private pace = 0;
    private swung: Sprung = Object.freeze({ speed: 0, value: 0 });

    constructor(cast: Cast, floor: Floor) {
        assert(cast.layout.rigs?.length === 2, 'the cast does not have 2 rigs');
        assert(Number.isFinite(floor.heading), 'the heading of the couple is not finite');

        this.cast = cast;
        this.follow = new Figure(cast, 'b_');
        this.lead = new Figure(cast, 'a_');
        this.moves = [{ from: floor, to: floor }, { from: floor, to: floor }];
    }

    public play(spent: number, pace: number, read: Read): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(pace > 0, 'the pace is not positive');
        assert(typeof read === 'function', 'the read callback is not a function');

        const floor = read(0);
        const before = Math.floor(this.beat);
        this.pace = ease(this.pace, pace, 5, spent);
        this.beat += spent * this.pace / BEAT_LONG;
        const index = Math.floor(this.beat);

        if (index !== before) {
            const [even, odd] = this.moves;
            const to = read(REST * BEAT_LONG / pace);

            if (index % 2 === 0) this.moves = [{ from: even.to, to }, odd];
            else this.moves = [even, { from: odd.to, to }];
        }

        const soon = read(0.1);
        const turning = (soon.heading - floor.heading) * 10;
        const walking = distance(floor.place, soon.place) * 10;
        this.stand(this.lead, LEAD, floor);
        this.stand(this.follow, FOLLOW, floor);
        this.embrace();
        this.swung = bob(this.swung, -turning * 0.16, 9, spent, 0.35);

        const hangs = tilt(walking * SKIRT_SWING, this.swung.value, -this.read_sway() * 2);
        this.follow.drape('b_skirt', hangs);
    }

    public read_pace(clock: number): number {
        assert(clock >= 0, 'the clock is negative');
        assert(this.beat >= 0, 'the beat is negative');

        const late = clock / BEAT_LONG + SWING - this.beat;
        const pace = 1 + clamp((late - Math.round(late)) * 0.6, -0.3, 0.3);
        assert(pace > 0, 'the pace is not positive');

        return pace;
    }

    private embrace(): void {
        const { cast, follow, lead } = this;
        const [back, shoulder] = [cast.read_spot('back'), cast.read_spot('shoulder')];
        lead.move_arm('Right', lay(HAND_BACK, lead.near(back)));
        follow.move_arm('Left', lay(HAND_SHOULDER, follow.near(shoulder)));
    }

    private read_foot(part: Part, side: Side, floor: Floor): Stance['legs'][Side] {
        assert(part.hips > 0, 'the hip height is not positive');
        assert(side.length > 0, 'the side is empty');
        assert(Number.isFinite(floor.heading), 'the heading of the couple is not finite');

        const index = Math.floor(this.beat);
        const parity = side === part.first ? 0 : 1;
        const { from, to } = this.moves[parity] ?? this.moves[0];
        const phase = this.beat - index;
        const steps = index % 2 === parity;
        const share = steps ? smooth(0, SWING, phase) : 1;
        const high = steps ? Math.sin(Math.min(1, phase / SWING) * Math.PI) * STEP_HIGH : 0;
        const hand = side === 'Left' ? 1 : -1;
        const home: Vector = [hand * 0.78 - ASTRIDE, part.ankle, 0.05];
        const own = rotate(spin(UP, part.facing), home);
        const spots = [from, to].map((spot) => add(
            spot.place,
            rotate(spin(UP, spot.heading), add(part.shift, own)),
        ));
        const world = mix_vector(spots[0] ?? floor.place, spots[1] ?? floor.place, share);
        const heading = from.heading + (to.heading - from.heading) * share;
        const root = add(floor.place, rotate(spin(UP, floor.heading), part.shift));
        const away = add(world, scale(root, -1));

        return {
            ankle: add(rotate(spin(UP, -floor.heading - part.facing), away), [0, high, 0]),
            pole: [hand * 0.16, 0, 1],
            toes: part.toes - high * 26,
            yaw: heading - floor.heading + hand * 7,
        };
    }

    private read_sway(): number {
        assert(this.beat >= 0, 'the beat is negative');

        return -Math.cos(Math.PI * (this.beat - SWING / 2));
    }

    private stand(figure: Figure, part: Part, floor: Floor): void {
        assert(figure !== null, 'the figure is null');
        assert(part.hips > 0, 'the hip height is not positive');
        assert(Number.isFinite(floor.heading), 'the heading of the couple is not finite');

        const hand = part.facing === 0 ? 1 : -1;
        const sway = this.read_sway() * hand;
        const lift = Math.cos(2 * Math.PI * (this.beat - SWING / 2)) * 0.07;
        const [nod, look, lean] = part.look;
        const root = add(floor.place, rotate(spin(UP, floor.heading), part.shift));
        const legs = {
            Left: this.read_foot(part, 'Left', floor),
            Right: this.read_foot(part, 'Right', floor),
        };
        const place: Vector = [sway * 0.42, 0, part.back];
        const high = Math.min(part.hips + lift, figure.read_highest(place, legs));
        figure.put(root, floor.heading + part.facing);
        figure.pose({
            arms: part.arms,
            chest: [
                tilt(part.arch[0], 0, sway * 1.6),
                tilt(part.arch[1], 0, sway * 1.2),
                tilt(part.arch[2], 0, sway),
            ],
            head: [
                tilt(nod * 0.4, look * 0.3, lean * 0.3),
                tilt(nod * 0.4, look * 0.3, lean * 0.3 - sway),
                tilt(nod * 0.5, look * 0.4, lean * 0.4 - sway),
            ],
            hips: tilt(0, 0, -sway * 2.4),
            legs,
            place: [place[0], high, place[2]],
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
    }
}

function lay(hand: Embrace, spot: Vector): Arm {
    assert(is_vector(hand.palm), 'the palm direction is not a valid vector');
    assert(is_vector(spot), 'the position is not a valid vector');

    return { ...hand, place: subtract(spot, scale(normalize(hand.palm), PALM_DEEP)) };
}
