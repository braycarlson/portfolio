import { mix, mix_vector, smooth } from '@/explainers/engine/easing';
import { add, normalize, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BASIS_STILL, rotate, spin, tilt } from '../../engine/basis';
import {
    Figure,
    mix_arms,
    mix_curls,
    type Arm,
    type Curl,
    type Stance,
} from '../../engine/figure';
import type { Cast } from '../../engine/cast';

const HEELS = 0.75;
const HEM_YAW = -98;
const KNEE: Vector = Object.freeze([0, 4.4, 0.3] as const);
const ROOT: Vector = Object.freeze([4.2, 0, 0] as const);
const STAND: Vector = Object.freeze([1.57, 11.7, 0.75] as const);
const SWAY_PACE = 1.428;
const UP: Vector = Object.freeze([0, 1, 0] as const);
const YAW = -68;

const CURLS_FLUNG: readonly Curl[] = Object.freeze([
    [6, 10, 6, 0],
    [12, 18, 12, 0],
    [76, 84, 50, 0],
    [74, 80, 46, 0],
    [74, 80, 44, 0],
]);

const CURLS_HELD: readonly Curl[] = Object.freeze([
    [18, 30, 20, 0],
    [14, 22, 14, 0],
    [48, 52, 30, 0],
    [66, 74, 40, 0],
    [70, 78, 42, 0],
]);

const CURLS_OPEN: readonly Curl[] = Object.freeze([
    [4, 8, 6, 0],
    [6, 10, 6, 0],
    [14, 16, 10, 0],
    [22, 22, 14, 0],
    [30, 28, 16, 0],
]);

const ARM_OPEN: Arm = Object.freeze({
    curls: CURLS_OPEN,
    palm: [0.35, 0.9, -0.2],
    place: [-2.9, 14.1, 4.9],
    pole: [-0.5, -1, 0.1],
    spread: 5,
    thumb: [4, -18],
    way: [-0.1, 0.35, 0.93],
} as const);

const ARM_REST: Arm = Object.freeze({
    curls: CURLS_OPEN,
    palm: [0.75, 0.35, -0.4],
    place: [-2.7, 14.3, 4.4],
    pole: [-0.5, -1, 0.1],
    spread: 4,
    thumb: [6, -12],
    way: [0.1, 0.75, 0.62],
} as const);

const ARM_SNAP: Arm = Object.freeze({
    curls: CURLS_HELD,
    palm: [0.72, 0.1, -0.6],
    place: [-2.7, 14.9, 4.2],
    pole: [-0.5, -1, 0.1],
    spread: 3,
    thumb: [22, -4],
    way: [0.12, 0.92, 0.36],
} as const);

export interface Act {
    readonly late: number;
    readonly opens: number;
    readonly snaps: number;
}

export class Singer {
    private readonly cast: Cast;
    private readonly figure: Figure;

    constructor(cast: Cast) {
        assert(cast.layout.rigs?.length === 1, 'one singer is on the stage');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public play(time: number, act: Act): void {
        assert(time >= 0, 'time ran backwards');
        assert(act.opens >= 0, 'a hand opens');
        assert(act.snaps >= 0, 'a hand snaps');

        const { cast, figure } = this;
        const struck = act.snaps * read_strike(act.late);
        const sway = Math.sin(time * SWAY_PACE);
        figure.put(ROOT, YAW);
        const held = figure.hold('Left', cast.read_grip('stand'), {
            inward: figure.toward([-0.7, 0, -0.7]),
            place: figure.near(STAND),
            way: figure.toward([0, -1, 0]),
        });
        const near: Arm = { ...held, pole: figure.toward([0.3, -0.8, 1]) };
        const raised = mix_arms(ARM_REST, read_snap(act.late), act.snaps);
        const far = mix_arms(raised, read_open(time), act.opens);
        figure.pose(read_stance(near, far, sway, struck));
        this.follow(time);
    }

    private follow(time: number): void {
        assert(time >= 0, 'time ran backwards');

        const { cast } = this;
        const head = cast.read('Head');
        const sings = 0.5 + 0.5 * Math.sin(time * 2.9) * Math.sin(time * 1.3 + 0.6);
        cast.move('jaw', head.turned, add(head.shift, rotate(head.turned, [0, -0.08 * sings, 0])));

        const { shift, turned } = cast.read('Hips');
        const from = add(rotate(turned, KNEE), shift);
        const hem = spin(UP, HEM_YAW);
        const floor = add(rotate(hem, KNEE), ROOT);
        cast.pin('hem', hem, KNEE, floor);
        cast.pin('knee', spin(UP, mix(YAW, HEM_YAW, 0.5)), KNEE, mix_vector(from, floor, 0.5));
    }
}

function read_open(time: number): Arm {
    assert(time >= 0, 'time ran backwards');

    const drift: Vector = [
        Math.sin(time * 0.6) * 0.12,
        Math.sin(time * 0.83 + 1) * 0.22,
        Math.sin(time * 0.47 + 2) * 0.16,
    ];

    return { ...ARM_OPEN, place: add(ARM_OPEN.place, drift) };
}

function read_snap(late: number): Arm {
    assert(Number.isFinite(late), 'a snap happens at a moment');

    const flung = smooth(0, 0.04, late) * (1 - smooth(0.34, 0.66, late));
    const press = smooth(-0.32, -0.08, late) * (1 - smooth(0, 0.05, late));
    const struck = read_strike(late);
    const [x, y, z] = ARM_SNAP.place;

    return {
        ...ARM_SNAP,
        curls: mix_curls(CURLS_HELD, CURLS_FLUNG, flung),
        place: [x, y + press * 0.22 - struck * 0.5, z - press * 0.1 + struck * 0.12],
        way: normalize([0.12, 0.92, 0.36 - press * 0.2 + struck * 0.7]),
    };
}

function read_stance(near: Arm, far: Arm, sway: number, struck: number): Stance {
    assert(near.curls.length === 5, 'a hand has five fingers');
    assert(far.curls.length === 5, 'a hand has five fingers');
    assert(Number.isFinite(sway), 'the singer sways');
    assert(struck >= 0, 'a snap is never undone');

    return {
        arms: { Left: near, Right: far },
        chest: [tilt(-6, 0, sway), tilt(-5, 0, sway), tilt(-2, struck * 1.5, sway)],
        head: [tilt(6, 0, 0), tilt(2, -6, -sway), tilt(-8 + struck * 3, -6, -sway)],
        hips: tilt(7, 0, -sway * 1.8),
        legs: {
            Left: { ankle: [1, 1, 0], pole: [0, 0, 1], toes: 0, yaw: 0 },
            Right: { ankle: [-1, 1, 0], pole: [0, 0, 1], toes: 0, yaw: 0 },
        },
        place: [sway * 0.24, 8.46 + HEELS - struck * 0.08, -0.35],
        shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
    };
}

export function read_strike(late: number): number {
    assert(Number.isFinite(late), 'a snap happens at a moment');

    if (late < 0) return 0;

    const struck = Math.exp(-late * 5.5) * smooth(0, 0.05, late);
    assert(struck <= 1, 'a snap is never harder than itself');

    return struck;
}
