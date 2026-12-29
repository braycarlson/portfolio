import { assert } from '@/assert';
import { clamp, mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { add, normalize, type Vector } from '@/philosophy/engine/vector';
import {
    read_air,
    read_height,
    read_line,
    type Part,
    type Reading,
} from '../../band/score';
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
const JAW_DROP = 0.12;
const KNEE: Vector = Object.freeze([0, 4.4, 0.3] as const);
const PARTED = 0.3;
const PITCH_MIDDLE = 67;
const PITCH_WIDE = 8;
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

interface Voice {
    readonly air: number;
    readonly high: number;
}

export class Singer {
    private readonly cast: Cast;
    private readonly figure: Figure;

    constructor(cast: Cast) {
        assert(cast.layout.rigs?.length === 1, 'the cast does not have 1 rig');

        this.cast = cast;
        this.figure = new Figure(cast);
    }

    public play(time: number, act: Act, { line, time: heard }: Part): void {
        assert(time >= 0, 'the time is negative');
        assert(act.opens >= 0, 'the opening of the hand is negative');
        assert(act.snaps >= 0, 'the strength of the snap is negative');
        assert(line.items.length > 0, 'the line has no items');
        assert(Number.isFinite(heard), 'the time of the song is not finite');

        const { cast, figure } = this;
        const struck = act.snaps * read_strike(act.late);
        const sway = Math.sin(time * SWAY_PACE);
        const pitch = (read_height(line, heard) - PITCH_MIDDLE) / PITCH_WIDE;
        const voice = { air: read_air(line, heard), high: clamp(pitch, -1, 1) };
        figure.put(ROOT, YAW);
        const held = figure.hold('Left', cast.read_grip('stand'), {
            inward: figure.toward([-0.7, 0, -0.7]),
            place: figure.near(STAND),
            way: figure.toward([0, -1, 0]),
        });
        const near: Arm = { ...held, pole: figure.toward([0.3, -0.8, 1]) };
        const raised = mix_arms(ARM_REST, read_snap(act.late), act.snaps);
        const far = mix_arms(raised, read_open(time), act.opens);
        figure.pose(read_stance({ far, near }, sway, struck, voice));
        this.follow(read_mouth(read_line(line, heard)));
    }

    private follow(mouth: number): void {
        assert(mouth >= 0, 'the opening of the mouth is negative');
        assert(mouth <= 1, 'the opening of the mouth is greater than 1');

        const { cast } = this;
        const head = cast.read('Head');
        const drop = rotate(head.turned, [0, -JAW_DROP * mouth, 0]);
        cast.move('jaw', head.turned, add(head.shift, drop));

        const { shift, turned } = cast.read('Hips');
        const from = add(rotate(turned, KNEE), shift);
        const hem = spin(UP, HEM_YAW);
        const floor = add(rotate(hem, KNEE), ROOT);
        cast.pin('hem', hem, KNEE, floor);
        cast.pin('knee', spin(UP, mix(YAW, HEM_YAW, 0.5)), KNEE, mix_vector(from, floor, 0.5));
    }
}

export function read_mouth({ last, late, rested, soon }: Reading): number {
    assert(last.force <= 1, 'the force of the note is greater than 1');
    assert(late >= 0, 'the time since the note is negative');
    assert(soon >= 0, 'the time until the next note is negative');
    assert(rested >= 0, 'the rest time is negative');

    const wide = clamp(0.35 + last.force * 0.6 + (last.pitch - PITCH_MIDDLE) * 0.025, 0.4, 0.95);
    const shaken = 0.05 * Math.sin((late - 0.4) * Math.PI * 10) * smooth(0.4, 0.8, late);
    const sung = mix(PARTED, wide + shaken, smooth(0, 0.09, late));
    const left = sung * (1 - smooth(0, 0.16, rested));
    const lead = Math.min(0.24, (late + soon) * 0.4);

    return mix(left, PARTED, smooth(-lead, 0, -soon));
}

function read_open(time: number): Arm {
    assert(time >= 0, 'the time is negative');

    const drift: Vector = [
        Math.sin(time * 0.6) * 0.12,
        Math.sin(time * 0.83 + 1) * 0.22,
        Math.sin(time * 0.47 + 2) * 0.16,
    ];

    return { ...ARM_OPEN, place: add(ARM_OPEN.place, drift) };
}

function read_snap(late: number): Arm {
    assert(Number.isFinite(late), 'the delay is not finite');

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

function read_stance(
    { far, near }: Readonly<Record<'far' | 'near', Arm>>,
    sway: number,
    struck: number,
    { air, high }: Voice,
): Stance {
    assert(near.curls.length === 5, 'the near hand does not have 5 fingers');
    assert(far.curls.length === 5, 'the far hand does not have 5 fingers');
    assert(Number.isFinite(sway), 'the sway is not finite');
    assert(struck >= 0, 'the strength of the snap is negative');
    assert(air >= 0, 'the air level is negative');
    assert(Number.isFinite(high), 'the pitch level is not finite');

    return {
        arms: { Left: near, Right: far },
        chest: [
            tilt(-6, 0, sway),
            tilt(-4.4 - air * 0.8, 0, sway),
            tilt(-1 - air * 1.6, struck * 1.5, sway),
        ],
        head: [
            tilt(6, 0, 0),
            tilt(2 - high, -6, -sway),
            tilt(-8 + struck * 3 - high * 2.5, -6, -sway),
        ],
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
    assert(Number.isFinite(late), 'the delay is not finite');

    if (late < 0) return 0;

    const struck = Math.exp(-late * 5.5) * smooth(0, 0.05, late);
    assert(struck <= 1, 'the strength of the snap is greater than 1');

    return struck;
}
