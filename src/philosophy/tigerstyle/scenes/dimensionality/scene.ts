import { assert } from '@/assert';
import { bob, ease, mix, mix_vector, smooth, type Sprung } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { CURLS_LOOSE } from '../../band/music';
import { Trumpeter } from '../../band/trumpeter';
import { BASIS_STILL, tilt } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, type Arm } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { BEAT, read_part } from './parts';
import {
    FAN_LONG,
    is_pressed,
    read_middle,
    read_row,
    read_strand,
    ROWS,
    VALVES,
    type Sound,
} from './sound';
import { read_valves, type Valves } from './valves';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const BAR_NEAR = -11.4;
const EMBER = read_hex('ff7a3c');
const GLANCE_APART = 2.3;
const GLANCE_SHARE = 0.68;
const GLANCE_TRAILS = 0.18;
const LAMP_BAR: Vector = Object.freeze([28, 16, -26] as const);
const LAMP_PLAYER: Vector = Object.freeze([4.6, 17, -26] as const);
const PLAYER_TURNED = 74;
const REACH_LONG = 34;
const STILLS = Object.freeze([13, 5, 5]);
const TONES = Object.freeze([2, 1, 2, 2, 1, 2, 1, 2] as const);

const GLANCES: readonly Pair[] = Object.freeze([
    [-30, -6],
    [26, -14],
    [-12, -18],
    [32, -4],
    [-24, 2],
    [14, -16],
] as const);

const LISTENERS = Object.freeze([
    Object.freeze({ name: 'a', pace: 3.1, place: [22.0, 0, 0.2], turned: -34 } as const),
    Object.freeze({ name: 'b', pace: 2.6, place: [26.5, 0, 0.3], turned: -44 } as const),
    Object.freeze({ name: 'c', pace: 2.8, place: [30.9, 0, 0.2], turned: -30 } as const),
] as const);

const LOOK = create_look({
    haze_deep: read_hex('0b3326'),
    haze_middle: read_hex('35a884'),
    haze_pale: read_hex('fff3cf'),
    lamp: LAMP_PLAYER,
    lamp_goal: [4, 9, 12],
    shade_angle: 62,
    shade_goal: [3, 9, 0],
    tones: read_tones([
        'ff8a2b',
        'fff1d6',
        'ffe066',
        'ffd2a6',
        '7df0c0',
        'ff7aa8',
        '9c8bff',
        'ff4b3a',
    ]),
});

const NARROW: Shot = Object.freeze({
    angle: 50,
    eye: [2, 13, 47],
    goal: [2.4, 11.6, 0],
    shift: [0, 0.26],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 9, eye: [5, 15.5, 46], goal: [2.6, 14.9, 1], shift: [0.1, 0] },
    narrow: [
        NARROW,
        { ...NARROW, angle: 24, goal: [26.4, 12.2, 1] },
        { ...NARROW, angle: 52, goal: [5.2, 10.6, 0] },
    ],
    opening: [2.2, 5.0],
    shots: [
        { angle: 20, eye: [2, 13, 47], goal: [3.0, 12.1, 0], shift: [0, 0] },
        { angle: 16.4, eye: [22, 14, 46], goal: [26.4, 12.4, 1.2], shift: [0.36, 0] },
        { angle: 23.4, eye: [2, 11.5, 50], goal: [3.8, 10.3, 0], shift: [0, 0] },
    ],
    sway: 0.9,
} as const);

interface Splits {
    first: Sprung;
    second: Sprung;
    third: Sprung;
}

export class Dimensionality implements Scene {
    public readonly peak = { fixed: 0.18, pixels: 0.71 };
    public readonly start = { fixed: 0.18, pixels: 0.45 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly dots: Ink;
    private readonly listeners: readonly Figure[];
    private readonly splits: Splits = {
        first: { speed: 0, value: 0 },
        second: { speed: 0, value: 0 },
        third: { speed: 0, value: 0 },
    };
    private readonly strands: Ink;
    private readonly trumpeter: Trumpeter;
    private clock = 0;
    private heed = 0;
    private near = 0;
    private reach = 0;
    private step = 0;
    private tangle = 0;
    private world = 0;

    private constructor(cast: Cast, trumpeter: Trumpeter, strands: Ink, dots: Ink) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(trumpeter !== null, 'the trumpeter is null');
        assert(strands !== null, 'the ink of the strands is null');
        assert(dots !== null, 'the ink of the dots is null');

        this.cast = cast;
        this.dots = dots;
        this.listeners = LISTENERS.map(({ name }) => new Figure(cast, `${name}_`));
        this.strands = strands;
        this.trumpeter = trumpeter;
    }

    public static async load(library: Library): Promise<Dimensionality> {
        assert(library !== null, 'the library is null');

        const [cast, trumpeter] = await Promise.all([
            library.load(layout, address),
            Trumpeter.load(library),
        ]);
        const rows = Array.from({ length: ROWS }, (_, row) => `strand_${row}`);
        const strands = library.ink('strands', { points: 110, strokes: ROWS }, rows);
        const dots = library.ink('dots', { points: 14, strokes: ROWS * VALVES }, rows);

        return new Dimensionality(cast, trumpeter, strands, dots);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        if (now.step !== this.step) {
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.started > 2.4 ? now.spent : 0;

        const valves = read_valves(this.step, this.clock);
        this.advance(now, valves);
        this.play_trumpet(now, valves);
        this.pose_bar();
        this.paint(valves);
        this.show(now);

        const ember = this.cast.read_drawn('b_ember');

        return {
            casts: [this.trumpeter.cast, this.cast],
            clock: this.clock,
            front: 1,
            glows: [{ halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.5) }],
            haze: smooth(0.8, 4.2, now.started),
            inks: [this.strands, this.dots],
            look: {
                ...LOOK,
                lamp: mix_vector(LAMP_PLAYER, LAMP_BAR, this.tangle),
                shade_goal: [mix(3, 26, this.tangle), 9, 0],
            },
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [this.step === 0 ? null : { breath: 1, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private advance({ spent, started, step }: Now, { known }: Valves): void {
        assert(known.length === VALVES, 'the number of valves is incorrect');
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(step === this.step, 'the step differs from the current step');

        const { splits } = this;
        splits.first = bob(splits.first, at(known, 0), 8, spent, 0.5);
        splits.second = bob(splits.second, at(known, 1), 8, spent, 0.5);
        splits.third = bob(splits.third, at(known, 2), 8, spent, 0.5);
        this.tangle = ease(this.tangle, step === 1 ? 1 : 0, 2.2, spent);
        this.heed = ease(this.heed, this.tangle, 2.2, spent);
        this.near = ease(this.near, step === 2 ? 1 : 0, 2.2, spent);

        const goal = started < 2.4 ? 0 : step === 0 ? FAN_LONG : REACH_LONG;
        this.reach = ease(this.reach, goal, step === 0 ? 2.2 : 1.6, spent);
    }

    private paint({ late, row: played }: Valves): void {
        assert(late >= 0, 'the time since the note is negative');
        assert(played < ROWS, 'the row index is out of range');

        const { out, place } = this.trumpeter.read_bell();
        const { first, second, third } = this.splits;
        const sound: Sound = {
            bell: place,
            drop: mix(mix(4.3, 1.9, this.near), 1.2, this.tangle),
            known: [first.value, second.value, third.value],
            slope: out[1] / Math.max(0.2, out[0]),
            tangle: this.tangle,
            time: this.world,
        };
        const parted = Math.min(1, Math.max(0, third.value));
        const wide = mix(0.21, 0.30, parted);
        this.strands.clear();
        this.dots.clear();

        for (let row = 0; row < ROWS; row += 1) {
            const sounds = row === played ? 1.05 + 0.5 * Math.exp(-5 * late) : 0.6;
            const light = mix(1, sounds, Math.min(1, Math.max(0, first.value)) * (1 - this.near));
            this.strands.level(`strand_${row}`, {
                even: 0.4,
                light: mix(light, 1, this.tangle),
                slide: -this.world * 3.4,
            });
            this.dots.level(`strand_${row}`, { even: 1, light: row === played ? 1.5 : 0.7 });

            if (this.reach < 0.2) continue;

            this.strands.lay({
                facing: [0, 0, 1],
                group: row,
                seed: 0.17 + row * 0.11,
                tone: at(TONES, row),
                width: wide,
            }, (share) => read_strand(sound, row, share * this.reach));
            this.paint_dots(sound, row);
        }
    }

    private paint_dots(sound: Sound, row: number): void {
        assert(row < ROWS, 'the row index is out of range');
        assert(sound.known.length === VALVES, 'the number of valves is incorrect');

        const shown = smooth(FAN_LONG - 1.5, FAN_LONG - 0.2, this.reach)
            * (1 - smooth(FAN_LONG + 0.5, FAN_LONG + 2, this.reach));

        if (shown < 0.01) return;

        for (let valve = 0; valve < VALVES; valve += 1) {
            const size = 0.20 * Math.max(0, at(sound.known, valve)) * shown;
            const pressed = is_pressed(row, valve);
            const middle: Vector = [
                sound.bell[0] + FAN_LONG + 0.55 + valve * 0.62,
                read_middle(sound, FAN_LONG) + read_row(sound, row, FAN_LONG),
                -0.6,
            ];
            const round = pressed ? size * 0.55 : size;

            this.dots.lay({
                facing: [0, 0, 1],
                group: row,
                seed: 0.3 + row * 0.07 + valve * 0.19,
                tone: 1,
                width: pressed ? size * 1.25 : size * 0.42,
            }, (share) => {
                const angle = (share * 1.05 + 0.2) * Math.PI * 2;

                return add(middle, [Math.cos(angle) * round, Math.sin(angle) * round, 0]);
            });
        }
    }

    private pose_bar(): void {
        const shift = BAR_NEAR * this.near;
        const beat = Math.sin(this.world / BEAT * Math.PI);
        this.cast.move('bar', BASIS_STILL, [shift, 0, 0]);

        for (const [index, { pace, place, turned }] of LISTENERS.entries()) {
            const listener = at(this.listeners, index);
            const slot = this.world / pace + index * GLANCE_APART;
            const glance = read_glance(slot);
            const yaw = glance[0] * this.heed;
            const pitch = glance[1] * this.heed;
            const trail = read_glance(slot - GLANCE_TRAILS)[0] * this.heed;
            const nod = (3 + 4.5 * beat) * this.near;
            const back = this.heed * 7;
            const lean = Math.sin(this.world * 0.9 + index * 2) * 1.2;
            listener.put([place[0] + shift, place[1], place[2]], turned);
            listener.pose({
                arms: {
                    Left: this.read_elbow(listener, 1, place[0] + shift),
                    Right: this.read_elbow(listener, -1, place[0] + shift),
                },
                chest: [
                    tilt(13 - back + lean, trail * 0.1),
                    tilt(9 - back + nod * 0.3, trail * 0.1, lean),
                    tilt(6, trail * 0.12),
                ],
                head: [
                    tilt(-4),
                    tilt(-4 + (pitch + nod) * 0.35, yaw * 0.3),
                    tilt(-6 + (pitch + nod) * 0.65, yaw * 0.45, yaw * 0.12),
                ],
                hips: BASIS_STILL,
                legs: {
                    Left: { ankle: [1.0, 2.6, 2.6], pole: [0, 0.4, 1], toes: 0, yaw: 0 },
                    Right: { ankle: [-1.0, 2.6, 2.6], pole: [0, 0.4, 1], toes: 0, yaw: 0 },
                },
                place: [0, 8.2, 0],
                shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
            });
        }
    }

    private play_trumpet({ started }: Now, { down }: Valves): void {
        assert(started >= 0, 'the scene time is negative');
        assert(down.length === VALVES, 'the number of valves is incorrect');

        const { cast } = this.trumpeter;
        cast.dye(LOOK.tones);
        cast.put(VECTOR_ZERO, PLAYER_TURNED);

        this.trumpeter.play({
            beat: this.world / BEAT * 2,
            energy: 1,
            grown: smooth(1.0, 4.4, started),
            light: 1,
            time: this.world,
        }, read_part(this.step, this.clock), down);

        cast.level('horn', { grown: smooth(0.8, 3.0, started), light: 1.05 });
    }

    private read_elbow(listener: Figure, hand: number, middle: number): Arm {
        assert(listener !== null, 'the listener is null');
        assert(Math.abs(hand) === 1, 'the hand sign is not 1 or -1');
        assert(Number.isFinite(middle), 'the position of the listener is not finite');

        return {
            curls: CURLS_LOOSE,
            palm: listener.toward(normalize([hand * -0.25, -1, 0])),
            place: listener.near([middle + hand * 0.95 - 0.5, 10.92, 3.5]),
            pole: [hand * 0.9, -0.8, -0.2],
            spread: 4,
            thumb: [16, 8],
            way: listener.toward(normalize([hand * -0.75 - 0.1, 0, 0.55])),
        };
    }

    private show({ started }: Now): void {
        assert(started >= 0, 'the scene time is negative');

        const wide = Math.max(this.near, this.tangle);
        this.cast.level('title', { grown: smooth(0.4, 3.0, started), light: 1 });
        this.cast.level('bar', { light: 0.9 });
        this.cast.level('panels', { light: mix(0.6, 0.10, this.tangle) });

        for (const { name } of LISTENERS) this.cast.level(`listener_${name}`, { light: wide });
    }
}

function read_glance(slot: number): Pair {
    assert(Number.isFinite(slot), 'the glance slot is not finite');
    assert(slot > -GLANCES.length, 'the glance slot is out of range');

    const count = GLANCES.length;
    const turn = Math.floor(slot);
    const from = at(GLANCES, (turn + count) % count);
    const to = at(GLANCES, (turn + 1 + count) % count);
    const share = smooth(0, GLANCE_SHARE, slot - turn);

    return [mix(from[0], to[0], share), mix(from[1], to[1], share)];
}
