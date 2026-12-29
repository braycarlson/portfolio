import { assert } from '@/assert';
import { clamp, ease, mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import {
    aim,
    BASIS_STILL,
    rotate,
    spin,
    swivel,
    tilt,
    turn,
    type Basis,
} from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, type Arm, type Curl } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { read_chalk, read_mark } from './chalk';
import { MARKS, read_tab, TAB_FIRST, type Tab } from './tab';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const BEAT = 0.78;

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const COIN_FROM: Vector = Object.freeze([13.1, 12.95, 0.5] as const);
const COIN_TO: Vector = Object.freeze([-0.6, 10.92, 0.9] as const);
const CUSTOMER: Vector = Object.freeze([10.1, 0, 4.9] as const);
const EMBER = read_hex('ff7a3c');
const GLINT = read_hex('ffd66b');
const GLASS: Vector = Object.freeze([8.2, 10.4, 0.9] as const);
const HOST: Vector = Object.freeze([4.3, 0, -3.1] as const);
const HOST_TURNED = -24;
const STILLS = Object.freeze([12, 9.5, 3.9]);
const WRIST_TURNS = 16;

const CHALKED: readonly Curl[] = Object.freeze(layout.pen.curls.map((curl): Curl => (
    [at(curl, 0), at(curl, 1), at(curl, 2), at(curl, 3)]
)));
const CHALK_TIP = read_vector(layout.pen.nib);
const EDGE: Vector = Object.freeze([-0.15, 0.44, -0.49] as const);
const FLAT: readonly Curl[] = Object.freeze([
    [4, 8, 6, 0],
    [2, 8, 6, 0],
    [2, 9, 6, 0],
    [3, 10, 7, 0],
    [5, 12, 8, 0],
]);
const LOOSE: readonly Curl[] = Object.freeze([
    [10, 14, 10, 0],
    [16, 22, 14, 0],
    [20, 28, 16, 0],
    [24, 32, 18, 0],
    [28, 36, 20, 0],
]);
const THUMB: Pair = Object.freeze([at(layout.pen.thumb, 0), at(layout.pen.thumb, 1)] as const);

const RESTS: Hold = Object.freeze({
    hand: aim([0.30, -0.12, 0.95], [0.85, -0.45, -0.28]),
    pole: [-0.7, -0.35, -0.8],
    spot: EDGE,
} as const);

const SHRUGS: Hold = Object.freeze({
    hand: aim([-0.82, 0.09, 0.57], [0.17, 0.89, 0.42]),
    pole: [0.11, -0.9, -0.5],
    spot: VECTOR_ZERO,
} as const);

const SWEEPS: Hold = Object.freeze({
    hand: aim([0.08, -0.5, 0.86], [0.7, -0.71, -0.06]),
    pole: [-0.9, 0.2, -0.4],
    spot: [0.283, 0.715, -0.405],
} as const);

const WIPES: Hold = Object.freeze({
    hand: aim([-0.75, 0.66, 0.15], [-0.66, -0.78, 0.13]),
    pole: [0.1, -1, -0.35],
    spot: EDGE,
} as const);

const WRITES: Hold = Object.freeze({
    hand: aim([-0.784, 0.62, -0.012], [-0.592, -0.754, -0.283]),
    pole: [0.1, -1, -0.35],
    spot: CHALK_TIP,
} as const);

const CALM = create_look({
    haze_deep: read_hex('141d33'),
    haze_middle: read_hex('6f86a8'),
    haze_pale: read_hex('fff4dc'),
    lamp: [10.4, 17.4, -26],
    lamp_goal: [2, 9, 12],
    shade_angle: 62,
    shade_goal: [3, 9, 0],
    tones: read_tones([
        '9db8f2',
        'fbf3e2',
        '5a7fd6',
        'ffd0a8',
        'ffc93f',
        '6d82c4',
        'e88a3a',
        'ffdc8c',
    ]),
});

const RED: Look = Object.freeze({
    ...CALM,
    haze_deep: read_hex('2a0308'),
    haze_middle: read_hex('b01a24'),
    haze_pale: read_hex('ff9a72'),
});

const NARROW: Shot = Object.freeze({
    angle: 48,
    eye: [1, 12.5, 50],
    goal: [0.1, 11.8, 0],
    shift: [0, 0.22],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 10, eye: [4, 14.5, 47], goal: [1.2, 13.6, -2], shift: [0.1, 0] },
    narrow: [
        NARROW,
        { ...NARROW, angle: 51 },
        { ...NARROW, angle: 46 },
    ],
    opening: [2.2, 5.0],
    shots: [
        { angle: 22.6, eye: [1, 12.6, 50], goal: [2.4, 10.3, 0], shift: [0, 0] },
        { angle: 25.6, eye: [1, 13.6, 52], goal: [2.9, 11.0, 0], shift: [0, 0] },
        { angle: 21.8, eye: [2, 14.6, 49], goal: [1.8, 10.7, 0], shift: [0, 0] },
    ],
    sway: 0.9,
} as const);

interface Hold {
    readonly hand: Basis;
    readonly pole: Vector;
    readonly spot: Vector;
}

export class ZeroTechnicalDebt implements Scene {
    public readonly peak = { fixed: 0.39, pixels: 1.05 };
    public readonly start = { fixed: 0.19, pixels: 0.5 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly chalk: Ink;
    private readonly customer: Figure;
    private readonly host: Figure;
    private before = TAB_FIRST;
    private clock = 0;
    private debt = 0;
    private seen = 0;
    private slump = 0;
    private step = 0;
    private tab = TAB_FIRST;
    private world = 0;

    private constructor(cast: Cast, chalk: Ink) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(chalk !== null, 'the chalk is null');

        this.cast = cast;
        this.chalk = chalk;
        this.customer = new Figure(cast);
        this.host = new Figure(cast, 'b_');
        this.customer.put(CUSTOMER, 200);
        this.host.put(HOST, HOST_TURNED);
        cast.move('stool', BASIS_STILL, CUSTOMER);
    }

    public static async load(library: Library): Promise<ZeroTechnicalDebt> {
        assert(library !== null, 'the library is null');

        const cast = await library.load(layout, address);
        const chalk = library.ink('chalk', { points: 12, strokes: MARKS }, ['mark']);

        return new ZeroTechnicalDebt(cast, chalk);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        if (now.step !== this.step) {
            this.before = this.tab;
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.started > 3.4 ? now.spent : 0;

        const tab = read_tab(this.step, this.clock, this.before);
        const owed = this.step === 1;
        this.tab = tab;
        this.debt = owed ? Math.max(tab.debt, this.debt) : ease(this.debt, 0, 3.6, now.spent);
        this.seen = ease(this.seen, owed && this.clock > 1.2 ? 1 : 0, 3, now.spent);
        this.slump = ease(this.slump, owed && this.clock > 6.2 ? 1 : 0, 1.6, now.spent);
        this.pose_customer(tab);
        this.pose_host(tab);
        this.pose_coin(tab);
        this.paint(tab);
        this.show(now);

        const ember = this.cast.read_drawn('ember');

        return {
            casts: [this.cast],
            clock: this.clock,
            front: 1,
            glows: [
                { halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.6) },
                {
                    halo: 0.25,
                    place: this.cast.read_drawn('coin'),
                    size: 0.9,
                    tint: scale(GLINT, tab.coin > 0 ? 0.10 * tab.gleam : 0),
                },
            ],
            haze: smooth(0.8, 4.2, now.started),
            inks: [this.chalk],
            look: this.read_look(),
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 1, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private hold({ hand, pole, spot }: Hold, goal: Vector): Arm {
        assert(hand.length === 3, 'the hand basis does not have 3 axes');
        assert(pole.length === 3, 'the pole vector does not have 3 coordinates');
        assert(spot.length === 3, 'the contact point does not have 3 coordinates');
        assert(goal.length === 3, 'the goal does not have 3 coordinates');

        const { host } = this;

        return {
            curls: CHALKED,
            palm: host.toward(hand[1]),
            place: host.near(subtract(goal, rotate(hand, spot))),
            pole: host.toward(pole),
            spread: 0,
            thumb: THUMB,
            way: host.toward(hand[0]),
        };
    }

    private paint({ drawn }: Tab): void {
        assert(drawn.length === MARKS, 'the number of drawn marks is incorrect');

        this.chalk.clear();
        this.chalk.level('mark', { even: 0.6, light: 1.05 });

        for (const [index, [from, to]] of drawn.entries()) {
            if (to - from < 0.02) continue;

            this.chalk.lay({
                facing: [0, 0, 1],
                group: 0,
                seed: 0.13 + index * 0.17,
                tone: 1,
                width: 0.145,
            }, (share) => read_mark(index, mix(from, to, share)));
        }
    }

    private pose_coin({ coin, gleam, pull }: Tab): void {
        assert(Number.isFinite(coin), 'the coin time is not finite');
        assert(gleam >= 0, 'the gleam of the coin is negative');
        assert(pull >= 0, 'the pull is negative');

        const landed = Math.max(0, coin - 1) * 0.95;
        const gone = coin < 0;
        this.cast.level('coin', { even: 1, light: gone ? 0 : 1.5 * gleam });

        if (gone) {
            this.cast.move('coin', BASIS_STILL, AWAY);

            return;
        }

        if (landed > 0) {
            const spun = 900 * (1 - Math.exp(-1.4 * landed));
            const fallen = smooth(1.25, 1.7, landed);
            const pulled = scale([1.4, 0, -2.7], pull);
            const low = mix(0, -0.46, fallen) - 8 * smooth(4.02, 4.3, landed);
            const place = add(add(COIN_TO, pulled), [0, low, 0]);
            const upright = turn(spin([0, 1, 0], spun), spin([1, 0, 0], 90 * (1 - fallen)));
            this.cast.move('coin', upright, place);

            return;
        }

        const flown = mix_vector(COIN_FROM, COIN_TO, coin);
        const high = 5.6 * 4 * coin * (1 - coin);
        this.cast.move('coin', spin([1, 0, 0.35], 90 + coin * 1440), add(flown, [0, high, 0]));
    }

    private pose_customer(tab: Tab): void {
        assert(tab.drink >= 0, 'the progress of the drink is negative');

        const { customer, seen, slump } = this;
        const breath = Math.sin(this.world * 1.15);
        const nod = Math.sin(this.world / BEAT * Math.PI) * (1 - seen);
        const back = seen * (1 - slump) * 9;
        const idle = this.read_right(tab);
        const stance = {
            chest: [
                tilt(9 - back + slump * 13 + breath * 0.6, seen * 3),
                tilt(8 - back * 0.5 + slump * 12, seen * 4),
                tilt(7 + slump * 8 - tab.drink * 5, seen * 4),
            ],
            head: [
                tilt(2 + slump * 9, seen * 9),
                tilt(-3 + slump * 10 - tab.drink * 8, 5 + seen * 12),
                tilt(-4 + slump * 12 - tab.drink * 15 + nod * 2, 7 + seen * 14, seen * 3),
            ],
            hips: tilt(6),
            legs: {
                Left: { ankle: [1.5, 3.7, 1.1], pole: [0.75, 0.2, 1], toes: 0, yaw: 24 },
                Right: { ankle: [-1.5, 3.7, 1.1], pole: [-0.75, 0.2, 1], toes: 0, yaw: -24 },
            },
            place: [0, 8.35, 0],
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        } as const;
        customer.pose({ ...stance, arms: { Left: idle, Right: idle } });

        const glass = this.pose_glass(tab);
        customer.pose({ ...stance, arms: { Left: glass, Right: idle } });
    }

    private pose_glass({ drink }: Tab): Arm {
        assert(drink >= 0, 'the progress of the drink is negative');
        assert(drink <= 1, 'the progress of the drink is greater than 1');

        const { customer } = this;
        const { shift, turned } = this.cast.read('Head');
        const [x = 0, y = 0, z = 0] = layout.mouth;
        const mouth = add(rotate(turned, [x, y, z]), shift);
        const sip = normalize(rotate(turned, [0.05, 0.55, -0.8]));
        const axis = normalize(mix_vector([0, 1, 0], sip, drink));
        const low = add(mouth, scale(sip, -0.95));
        const place = add(mix_vector(GLASS, low, drink), [0, 1.2 * drink * (1 - drink), 0]);
        const stand = aim(axis, [1, 0, 0]);
        this.cast.move('glass', turn(stand, [[0, 1, 0], [1, 0, 0], [0, 0, -1]]), place);

        const held = customer.hold('Left', this.cast.read_grip('glass'), {
            inward: customer.toward([0.86, 0, -0.5]),
            place: customer.near(add(place, scale(axis, 0.52))),
            way: customer.toward(scale(axis, -1)),
        });

        return { ...held, pole: customer.toward([-0.8, -0.75, 0.35]) };
    }

    private pose_host(tab: Tab): void {
        assert(tab.drawn.length === MARKS, 'the number of drawn marks is incorrect');

        const { host, seen } = this;
        const sway = Math.sin(this.world * 0.9);
        const looks = Math.max(0, tab.reach);
        const beat = Math.sin(this.world / BEAT * Math.PI);
        const watched = mix(1, 0.2, looks) * (1 - tab.shrug * 0.6);
        host.pose({
            arms: {
                Left: host.swing('Left', this.read_rest(looks), this.read_shrug(), tab.shrug),
                Right: this.swing(
                    this.swing(this.read_sweep(tab), this.read_writing(tab), looks, 0.9),
                    this.hold(SHRUGS, [0.5, 12.8, -0.6]),
                    tab.shrug,
                ),
            },
            chest: [
                tilt(5 - tab.shrug * 7, -8 * looks, sway * 0.8),
                tilt(4 - tab.shrug * 5, -9 * looks, sway * 0.6),
                tilt(3, -9 * looks),
            ],
            head: [
                tilt(3, 9 * watched),
                tilt(2 + beat * 1.2, 13 * watched),
                tilt(2 + beat * 1.6, 17 * watched, tab.shrug * 11 + seen * sway * 3),
            ],
            hips: tilt(4, -6 * looks),
            legs: {
                Left: { ankle: [1, 0.92, 0], pole: [0, 0, 1], toes: 0, yaw: 10 },
                Right: { ankle: [-1, 0.92, 0], pole: [0, 0, 1], toes: 0, yaw: -10 },
            },
            place: [1.5 * looks * smooth(11, MARKS, tab.mark + tab.stroke), 8.9, 0],
            shoulders: {
                Left: tilt(0, 0, 10 * tab.shrug),
                Right: tilt(0, 0, -10 * tab.shrug),
            },
        });
    }

    private read_look(): Look {
        const { debt } = this;
        const red = smooth(0.04, 0.6, debt);

        return {
            ...CALM,
            haze_deep: mix_vector(CALM.haze_deep, RED.haze_deep, red),
            haze_middle: mix_vector(CALM.haze_middle, RED.haze_middle, red),
            haze_pale: mix_vector(CALM.haze_pale, RED.haze_pale, red),
        };
    }

    private read_rest(looks: number): Arm {
        assert(looks >= 0, 'the turn of the head is negative');

        const { host } = this;
        const [, , ahead] = spin([0, 1, 0], 20 * looks);

        return {
            curls: FLAT,
            palm: host.toward([0, -1, 0]),
            place: host.near([7.1, 10.62, 0.2]),
            pole: [0.1, 0.2, -1],
            spread: 7,
            thumb: [10, -14],
            way: host.toward(ahead),
        };
    }

    private read_right({ coin }: Tab): Arm {
        assert(Number.isFinite(coin), 'the coin time is not finite');

        const { customer, slump } = this;
        const raised = this.step === 2 ? read_toss(coin) : 0;
        const leant: Arm = {
            curls: LOOSE,
            palm: customer.toward([0, -1, 0]),
            place: customer.near([11.9, 10.7 - 0.02 * slump, 1.0]),
            pole: mix_vector([-0.7, 0, -0.75], [-0.9, 0.1, 0.35], slump),
            spread: 5,
            thumb: [16, -8],
            way: customer.toward(normalize(mix_vector([-0.5, 0.05, -0.86], [-1, 0.05, 0], slump))),
        };
        const tossed: Arm = {
            ...leant,
            place: customer.near([13.2, 12.4, 0.6]),
            pole: [-0.1, -1, -0.35],
            way: customer.toward(normalize([0.3, 0.1, -0.95])),
        };
        const turned: Vector = [-3.6 * raised * (1 - raised), mix(-1, 0.9, raised), 0.1];

        return {
            ...customer.swing('Right', leant, tossed, raised),
            palm: customer.toward(normalize(turned)),
        };
    }

    private read_shrug(): Arm {
        const { host } = this;

        return {
            curls: LOOSE,
            palm: host.toward(normalize([-0.21, 0.83, 0.52])),
            place: host.near([7.7, 12.75, 0.3]),
            pole: [0.1, -0.9, -0.5],
            spread: 9,
            thumb: [-10, -26],
            way: host.toward(normalize([0.74, 0.09, 0.67])),
        };
    }

    private read_sweep({ pull, sweep }: Tab): Arm {
        assert(pull >= 0, 'the pull is negative');
        assert(sweep >= 0, 'the sweep is negative');

        const rest = this.hold(RESTS, [2.4, 10.42, -0.7]);

        if (sweep < 0.001) return rest;

        const over = add(COIN_TO, [1.4 * pull, -0.5, -2.7 * pull]);

        return this.swing(rest, this.hold(SWEEPS, over), sweep, 0.8);
    }

    private read_writing(tab: Tab): Arm {
        assert(tab.reach >= 0, 'the reach is negative');

        const tip = read_chalk(tab);

        if (tab.wipes) return this.hold(WIPES, tip);

        const { high, low } = layout.board;
        const raised = clamp((tip[1] * 2 - high - low) / (high - low), -1, 1);
        const hand = turn(spin([0, 0, 1], -WRIST_TURNS * raised), WRITES.hand);

        return this.hold({ ...WRITES, hand }, tip);
    }

    private show({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const { debt } = this;
        const grown = smooth(1.0, 4.4, started);
        const covered = smooth(0.25, 0.8, debt);
        this.cast.level('board', { grown: smooth(0.6, 2.4, started), light: 0.8 });
        this.cast.level('title', { grown: smooth(1.2, 4.2, started), light: 1.1 });
        this.cast.level('player', { grown, light: mix(1, 0.24, covered) });
        this.cast.level('barman', { grown, light: mix(1, 0.6, covered) });
        this.cast.level('tab', { even: 0.6, grown: debt, light: debt > 0.002 ? 1 : 0 });
        this.cast.level('empties', { grown: Math.min(1, debt * 2.6), light: 0.85 });
        this.cast.level('padding', { grown, light: mix(0.42, 0.10, covered) });

        for (const name of ['counter', 'rail', 'stool']) {
            this.cast.level(name, { grown, light: 0.8 });
        }

        for (const name of ['ashtray', 'glass']) this.cast.level(name, { grown });
    }

    private swing(from: Arm, to: Arm, share: number, lift = 0): Arm {
        assert(from.curls.length === to.curls.length, 'the numbers of fingers differ');
        assert(share >= 0, 'the share is negative');
        assert(share <= 1, 'the share is greater than 1');
        assert(lift >= 0, 'the lift is negative');

        const [way, palm] = swivel(aim(from.way, from.palm), aim(to.way, to.palm), share);
        const swung = this.host.swing('Right', from, to, share);
        const place = add(swung.place, [0, lift * Math.sin(Math.PI * share), 0]);

        return { ...swung, palm, place, way };
    }
}

function read_toss(coin: number): number {
    assert(Number.isFinite(coin), 'the coin time is not finite');

    const raised = smooth(-0.9, -0.04, coin) * (1 - smooth(0.5, 1.2, coin));
    assert(raised >= 0, 'the lift of the hand is negative');

    return raised;
}

function read_vector(values: readonly number[]): Vector {
    assert(values.length === 3, 'the vector does not have 3 values');

    return [at(values, 0), at(values, 1), at(values, 2)];
}
