import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    cross,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, spin, tilt, type Basis } from '../../engine/basis';
import {
    Figure,
    mix_arms,
    mix_curls,
    type Arm,
    type Curl,
    type Grip,
    type Side,
    type Stance,
} from '../../engine/figure';
import type { Cast } from '../../engine/cast';

const APART = 1.2;
const FREE_TURN = 45;
const HAND_HIGH = 16.5;
const HAND_LOW = 11.3;
const ROOT: Vector = Object.freeze([-3.1, 0, 1] as const);
const TILTS = Object.freeze({ haul: 6, torch: 5 });
const TORCH: Vector = Object.freeze([-2.55, 12.7, 3.65] as const);
const TORCH_POLE: Vector = Object.freeze([0.4, -0.6, 0.05] as const);
const YAW = 64;

export const HAUL: Vector = Object.freeze([-0.1, 0, 2.35] as const);
export const HAUL_LONG = HAND_HIGH - HAND_LOW;

const CURLS_OPEN: readonly Curl[] = Object.freeze([
    [6, 14, 12, 0],
    [30, 34, 20, -2],
    [34, 38, 22, 4],
    [36, 40, 24, 9],
    [36, 40, 24, 14],
]);

export interface Work {
    readonly goal: Vector;
    readonly lit: number;
    readonly pulls: number;
}

export class Crew {
    private readonly cast: Cast;
    private readonly figure: Figure;
    private readonly grips: Readonly<Record<keyof typeof TILTS, readonly Grip[]>>;

    constructor(cast: Cast) {
        assert(cast.layout.rigs?.length === 1, 'the cast does not have 1 rig');

        this.cast = cast;
        this.figure = new Figure(cast);
        this.grips = { haul: read_grips(cast, 'haul'), torch: read_grips(cast, 'torch') };
    }

    public play(time: number, { goal, lit, pulls }: Work): void {
        assert(time >= 0, 'the time is negative');
        assert(goal.length === 3, 'the goal does not have 3 coordinates');
        assert(lit >= 0, 'the level of the flashlight is negative');
        assert(pulls >= 0, 'the number of pulls is negative');

        const { figure } = this;
        figure.put(ROOT, YAW);
        const share = pulls % 1;
        const pulled = Math.sin(Math.PI * smooth(0, 0.9, share)) * (1 - lit);
        const right = this.haul('Right', pulls);
        const aimed = this.aim(goal, lit);
        const arms = {
            Left: this.haul('Left', pulls),
            Right: mix_arms(right, aimed, lit),
        };
        const looks = normalize(subtract(figure.near(goal), [0, 15.3, 0.4]));
        figure.pose(read_stance(arms, looks, time, pulled, Math.floor(pulls) % 2 === 0 ? 1 : -1));
        this.carry(goal, lit);
    }

    private aim(goal: Vector, lit: number): Arm {
        assert(goal.length === 3, 'the goal does not have 3 coordinates');
        assert(lit >= 0, 'the level of the flashlight is negative');

        const { figure, grips } = this;
        const way = normalize(subtract(figure.near(goal), TORCH));

        return figure.grasp('Right', grips.torch, {
            inward: [1, 0, 0],
            place: add(TORCH, scale(way, -0.35)),
            way: scale(way, -1),
        }, TORCH_POLE);
    }

    private carry(goal: Vector, lit: number): void {
        assert(goal.length === 3, 'the goal does not have 3 coordinates');
        assert(lit >= 0, 'the level of the flashlight is negative');

        const { cast, figure } = this;
        const hip = figure.where('Hips');
        const stowed = add(hip, [-1.86, 0.6, 0.9]);
        const spot = mix_vector(stowed, TORCH, lit);
        const way = normalize(mix_vector(
            [0.05, 1, 0.12],
            normalize(subtract(figure.near(goal), TORCH)),
            lit,
        ));
        const { shift, turned } = read_root();
        const world = normalize(rotate(turned, way));
        cast.move('torch', read_frame(world), add(shift, rotate(turned, spot)));
    }

    private haul(side: Side, pulls: number): Arm {
        assert(side.length > 0, 'the side is empty');
        assert(pulls >= 0, 'the number of pulls is negative');

        const { figure, grips } = this;
        const hand = side === 'Right' ? 1 : -1;
        const pulling = (Math.floor(pulls) % 2 === 0) === (side === 'Right');
        const share = smooth(0, 0.86, pulls % 1);
        const free = pulling ? 0 : Math.sin(Math.PI * share);
        const high = pulling ? mix(HAND_HIGH, HAND_LOW, share) : mix(HAND_LOW, HAND_HIGH, share);
        const held = figure.grasp(side, grips.haul, {
            inward: [hand, 0, 0],
            place: add(
                figure.near(add(HAUL, [0, high, 0])),
                scale([-hand, 0, -0.35], APART * free),
            ),
            way: [0, hand, 0],
        }, [-0.8 * hand, -1, 0.1]);

        return {
            ...held,
            curls: mix_curls(held.curls, CURLS_OPEN, free),
            palm: rotate(spin(held.way, -FREE_TURN * hand * free), held.palm),
        };
    }
}

function read_frame(way: Vector): Basis {
    assert(way.length === 3, 'the flashlight direction does not have 3 coordinates');

    const across = normalize(cross(way, Math.abs(way[1]) > 0.95 ? [0, 0, 1] : VECTOR_UP));

    return [across, way, cross(across, way)];
}

function read_grips(cast: Cast, name: keyof typeof TILTS): readonly Grip[] {
    assert(cast !== null, 'the cast is null');
    assert(TILTS[name] > 1, 'the number of tilts is less than 2');

    return Array.from({ length: TILTS[name] }, (_, tilt) => cast.read_grip(`${name}_${tilt}`));
}

function read_root(): { readonly shift: Vector; readonly turned: Basis } {
    return { shift: ROOT, turned: tilt(0, YAW, 0) };
}

function read_stance(
    arms: Readonly<Record<Side, Arm>>,
    looks: Vector,
    time: number,
    pulled: number,
    hand: number,
): Stance {
    assert(arms.Left.curls.length === 5, 'the left hand does not have 5 fingers');
    assert(looks.length === 3, 'the view direction does not have 3 coordinates');
    assert(time >= 0, 'the time is negative');
    assert(pulled >= 0, 'the pulled distance is negative');
    assert(Math.abs(hand) === 1, 'the hand sign is not 1 or -1');

    const yaw = Math.max(-62, Math.min(62, Math.atan2(looks[0], looks[2]) * 180 / Math.PI));
    const pitch = Math.max(-34, Math.min(30, -Math.asin(looks[1]) * 180 / Math.PI));
    const breath = Math.sin(time * 1.3) * 0.6;
    const glance = yaw * (1 - 0.3 * pulled);
    const twist = hand * pulled;

    return {
        arms,
        chest: [
            tilt(1 + pulled * 1.5, yaw * 0.05 - twist * 4, 0),
            tilt(pulled * 1.5 + breath, yaw * 0.08 - twist * 5, 0),
            tilt(pulled - breath, yaw * 0.10 - twist * 4, 0),
        ],
        head: [
            tilt(pitch * 0.25 - pulled, glance * 0.22 + twist * 5, 0),
            tilt(pitch * 0.25 - pulled, glance * 0.24 + twist * 5, 0),
            tilt(pitch * 0.45 - pulled, glance * 0.30 + twist * 6, 0),
        ],
        hips: tilt(pulled * 2, -twist * 3, 0),
        legs: {
            Left: { ankle: [0.95, 0.84, 1.25], pole: [0.2, 0, 1], toes: 0, yaw: 6 },
            Right: { ankle: [-1.15, 0.84, -1.2], pole: [-0.35, 0, 1], toes: 0, yaw: -28 },
        },
        place: [0, 8.36 - pulled * 0.7, -0.72 - pulled * 0.45],
        shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
    };
}
