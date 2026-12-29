import { assert } from '@/assert';
import { bob, clamp, ease, mix, mix_vector, smooth, type Sprung } from '@/philosophy/engine/easing';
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
import { Saxophonist } from '../../band/saxophonist';
import { aim, BASIS_STILL, rotate, tilt, turn } from '../../engine/basis';
import { Camera, is_slim, type CameraPlan } from '../../engine/camera';
import { Figure, mix_arms, type Arm } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { advance_title, read_title, TITLE_BLANK, type Title } from '../../engine/title';
import { NOTES_MOST, paint_lane, paint_notes, read_lane } from './lanes';
import { read_sheet, read_swing, read_wave } from './leader';
import { PLAYERS, read_part } from './parts';
import {
    FLIGHT_NONE,
    LEAVE_SECONDS,
    read_leaving,
    read_score,
    STAFFS,
    type Flight,
    type Score,
} from './score';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Look, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const BEAT = 0.5;
const EMBER = read_hex('ff7a3c');
const FACING = 74;
const GOLD = read_hex('ffc637');
const HELD_SECONDS = 0.8;
const NOTE_SMALLEST = 2.2;
const PLAYER_FACING = -30;
const SLIP_OFF = 0.46;
const STILLS = Object.freeze([4.72, 4.5, 8.4]);
const TITLE_NARROW: Vector = Object.freeze([24.4, 5.8, 0] as const);
const TITLE_PACE = Object.freeze({ erase: 1.4, write: 3 } as const);
const WAIST: Vector = Object.freeze([0, 10.2, -0.9] as const);

const PODIUM = read_vector(layout.podium.place);
const SPOTS: readonly Vector[] = Object.freeze(layout.section.spots.map(read_vector));

const GOALS: readonly Vector[] = Object.freeze(SPOTS.map((spot) => (
    add(subtract(spot, PODIUM), [0, 12.4, 1.2])
)));

const LAMP_BAND: Vector = Object.freeze([5.5, 21.5, -28] as const);
const LAMP_CLOSE: Vector = Object.freeze([-4.2, 24.0, -28] as const);
const LAMP_GOAL: Vector = Object.freeze([2, 9, 12] as const);
const LAMP_GOAL_BAND: Vector = Object.freeze([9, 9, 12] as const);
const LAMP_LEADER: Vector = Object.freeze([-4.0, 20.5, -28] as const);

const LOOK = create_look({
    haze_deep: read_hex('1d050f'),
    haze_middle: read_hex('8a1e3c'),
    haze_pale: read_hex('ffdcb4'),
    lamp: LAMP_LEADER,
    lamp_goal: LAMP_GOAL,
    shade_angle: 78,
    shade_goal: [4, 9, 0],
    smoke_back: read_hex('ffe6d0', 1.4),
    tones: read_tones([
        'fff3dc',
        'ffc637',
        'ff5d4a',
        'ffcfa6',
        'a9c0ff',
        '3f6dff',
        'b48cff',
        '0b0a14',
    ]),
});

const SECTION = read_tones([
    '4a78ff',
    'ffc637',
    'ff5d7a',
    'ffcfa6',
    'ff7a34',
    '58d6c4',
    'fff6cf',
    'dfe6ff',
]);

const WIDE: Shot = Object.freeze({
    angle: 36.2,
    eye: [0, 12, 50],
    goal: [1.9, 11.8, 0],
    shift: [0, 0],
} as const);

const WIDE_NARROW: Shot = Object.freeze({
    ...WIDE,
    angle: 53,
    goal: [9.4, 11.6, 0],
    shift: [0, 0.2],
} as const);

const CLOSE: Shot = Object.freeze({
    angle: 17.5,
    eye: [1.5, 15.5, 49],
    goal: [-0.4, 15.4, 2],
    shift: [0.10, 0],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...CLOSE, angle: 13, goal: [-2.4, 17.4, 2] },
    narrow: [
        WIDE_NARROW,
        WIDE_NARROW,
        WIDE_NARROW,
        { ...CLOSE, angle: 22, goal: [-1.0, 15.2, 2], shift: [0, 0.2] },
    ],
    opening: [2.0, 4.8],
    shots: [WIDE, WIDE, WIDE, CLOSE],
    sway: 0.9,
} as const);

export class ControlPlane implements Scene {
    public readonly peak = { fixed: 0.7, pixels: 0.97 };
    public readonly start = { fixed: 0.18, pixels: 0.52 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly lanes: Ink;
    private readonly leader: Figure;
    private readonly notes: Ink;
    private readonly section: readonly Saxophonist[];
    private clock = 0;
    private energy: readonly number[] = Object.freeze([0, 0, 0, 0]);
    private flights: readonly Flight[] = SPOTS.map(() => FLIGHT_NONE);
    private held = 0;
    private left: readonly Flight[] = SPOTS.map(() => FLIGHT_NONE);
    private light: readonly number[] = Object.freeze([0, 0, 0, 0]);
    private lit = 0;
    private near = 0;
    private step = 0;
    private swung: Sprung = Object.freeze({ speed: 0, value: 6 });
    private title: Title = TITLE_BLANK;
    private world = 0;

    private constructor(cast: Cast, section: readonly Saxophonist[], lanes: Ink, notes: Ink) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(section.length === PLAYERS, 'the number of saxophonists is incorrect');
        assert(lanes !== null, 'the ink of the lanes is null');
        assert(notes !== null, 'the ink of the notes is null');

        this.cast = cast;
        this.lanes = lanes;
        this.leader = new Figure(cast);
        this.leader.put(PODIUM, FACING);
        this.notes = notes;
        this.section = section;
    }

    public static async load(library: Library): Promise<ControlPlane> {
        assert(library !== null, 'the library is null');

        const [cast, ...section] = await Promise.all([
            library.load(layout, address),
            ...SPOTS.map((_, copy) => Saxophonist.load(library, copy)),
        ]);
        const names = SPOTS.map((_, player) => `lane_${player}`);
        const lanes = library.ink('lanes', { columns: 2, points: 110, strokes: PLAYERS }, names);
        const notes = library.ink('notes', { points: 7, strokes: NOTES_MOST }, ['notes']);

        return new ControlPlane(cast, section, lanes, notes);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { spent, started } = now;

        if (now.step !== this.step) {
            this.left = this.flights;
            this.step = now.step;
            this.clock = 0;
        }

        this.world += spent;
        this.clock += started > 2.6 ? spent : 0;

        const score = read_score(this.step, this.clock);
        const waits = this.step === 2 ? 0.30 : 0.40;
        const swept = this.step === 1 ? this.clock > 1.9 : this.step > 1;
        const wanted = started > 1.8 && !swept;
        this.energy = this.energy.map((from, player) => (
            ease(from, at(score.plays, player), 10, spent)
        ));
        this.light = this.light.map((from, player) => (
            ease(from, mix(waits, 1, at(score.plays, player)), 9, spent)
        ));
        this.held = clamp(this.held + (this.step > 0 ? spent : -spent) / HELD_SECONDS, 0, 1);
        this.swung = bob(this.swung, 3 + 11 * score.nod, 8, spent, 0.3);
        this.title = advance_title(this.title, TITLE_PACE, wanted, spent);
        this.near = ease(this.near, score.close ? 1 : 0, 2.4, spent);
        this.lit = ease(this.lit, this.step === 0 ? 0 : Math.max(...score.plays), 1.6, spent);
        this.cast.dye(LOOK.tones);
        this.cast.put(VECTOR_ZERO, 0);
        this.cast.move('title', BASIS_STILL, is_slim(now.aspect) ? TITLE_NARROW : VECTOR_ZERO);
        this.cast.move('world', BASIS_STILL, VECTOR_ZERO);
        this.pose_section(started);
        this.pose_leader(score);
        this.paint(score, now.since);
        this.show(score, started);

        const ember = this.cast.read_drawn('ember');

        return {
            casts: [this.cast, ...this.section.map(({ cast }) => cast)],
            clock: this.clock,
            front: 1,
            glows: [
                { halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.6) },
                ...this.read_glows(),
            ],
            haze: smooth(0.4, 3.4, started),
            inks: [this.lanes, this.notes],
            look: this.read_look(),
            passed: spent,
            shot: this.camera.advance({ ...now, step: score.close ? 3 : this.step }),
            smokes: [{ breath: 0.8, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private paint({ flights }: Score, since: number): void {
        assert(flights.length === PLAYERS, 'the number of flights is incorrect');
        assert(since >= 0, 'the step time is negative');

        this.flights = since < LEAVE_SECONDS
            ? this.left.map((flight) => read_leaving(flight, since))
            : flights;
        this.lanes.clear();
        this.notes.clear();
        this.notes.level('notes', { even: 1, light: 1 });

        for (const [player, flight] of this.flights.entries()) {
            const bell = at(this.section, player).read_bell();
            const road = read_lane(bell, at(SPOTS, player), player, this.world);
            paint_lane(this.lanes, road, flight, player);

            if (flight.to - flight.from > NOTE_SMALLEST) {
                paint_notes(this.notes, road, flight, player);
            }
        }
    }

    private pose_leader(score: Score): void {
        assert(score.strikes.length === 2, 'the score does not have strikes for 2 hands');

        const { leader } = this;
        const { checking, high, nod, rest, strikes, struck } = score;
        const beat = Math.cos(this.world / BEAT * Math.PI * 2);
        const sway = Math.sin(this.world / BEAT * Math.PI / 2);
        const gaze = strikes.reduce((sum, { player, strength }) => (
            sum + strength * (14 - player * 9)
        ), 0);
        const down = Math.min(1, checking);
        const yaw = mix(22 + gaze, 15, down);
        const pitch = mix(nod * 15 - high * 9 * (1 - struck) + rest * beat * 3, 9, down);
        const stance = {
            chest: [
                tilt(1 + nod * 2.4 - high * 5 * (1 - struck), yaw * 0.10, sway * rest * 1.6),
                tilt(1 + nod * 2.0 - high * 4 * (1 - struck), yaw * 0.12, sway * rest * 1.2),
                tilt(nod * 1.6, yaw * 0.12),
            ],
            head: [
                tilt(2 + pitch * 0.25, yaw * 0.20),
                tilt(2 + pitch * 0.35, yaw * 0.25, sway * rest * 3),
                tilt(2 + pitch * 0.40, yaw * 0.25, sway * rest * 3),
            ],
            hips: tilt(nod * 1.2, gaze * 0.12, sway * rest * 1.2),
            legs: {
                Left: { ankle: [1.05, 0.92, 0.8], pole: [0.25, 0, 1], toes: 0, yaw: 16 },
                Right: { ankle: [-1.05, 0.92, -0.8], pole: [-0.35, 0, 1], toes: 0, yaw: -22 },
            },
            place: [sway * rest * 0.14, 8.92 - nod * 0.16, 0.1],
            shoulders: {
                Left: tilt(0, 0, 8 * at(strikes, 1).strength),
                Right: tilt(0, 0, -9 * Math.max(high * (1 - rest), at(strikes, 0).strength)),
            },
        } as const;
        const idle = this.read_left(score);
        leader.pose({ ...stance, arms: { Left: idle, Right: idle } });
        leader.pose({
            ...stance,
            arms: { Left: this.read_left(score), Right: this.read_right(score) },
        });

        const { shift, turned } = this.cast.read('Hips');
        this.cast.pin(
            'tails',
            turn(turned, tilt(this.swung.value, 0, sway * rest * 3)),
            WAIST,
            add(rotate(turned, WAIST), shift),
        );
    }

    private pose_section(started: number): void {
        assert(started >= 0, 'the scene time is negative');

        for (const [player, saxophonist] of this.section.entries()) {
            const energy = at(this.energy, player);
            saxophonist.cast.put(at(SPOTS, player), PLAYER_FACING);
            saxophonist.cast.dye(SECTION);
            saxophonist.play({
                beat: this.world / BEAT,
                energy: 1,
                grown: smooth(0.6 + player * 0.35, 2.8 + player * 0.35, started),
                light: at(this.light, player),
                time: this.world,
            }, read_part(this.step, this.clock, player), {
                look: -16,
                reach: energy * (this.step === 0 ? 0.3 : 1),
            });
        }
    }

    private read_glows(): readonly Glow[] {
        return this.section.map((saxophonist, player): Glow => ({
            halo: 0.5,
            place: saxophonist.read_sound(),
            size: 1.7,
            tint: scale(GOLD, 0.12 * at(this.energy, player)),
        }));
    }

    private read_left(score: Score): Arm {
        assert(score.strikes.length === 2, 'the score does not have strikes for 2 hands');

        const { held, leader } = this;
        const shoulder: Vector = [0.6, 14.1, -1.6];
        const wave = read_wave(score, shoulder, GOALS);
        const waving: Arm = {
            curls: wave.curls,
            palm: leader.toward(wave.palm),
            place: leader.near(add(PODIUM, wave.place)),
            pole: leader.toward([-0.2, -1, -0.5]),
            spread: 4,
            thumb: [18, -10],
            way: leader.toward(wave.way),
        };

        if (held === 0) {
            this.cast.move('page', BASIS_STILL, AWAY);
            this.cast.move('slip', BASIS_STILL, AWAY);

            return waving;
        }

        const { place, turned } = read_sheet(Math.min(1, score.sheet), smooth(0.25, 1, held));
        const spot = add(PODIUM, place);
        const [x = 0, y = 0] = layout.page.slip;
        this.cast.move('page', turned, spot);
        this.cast.move('slip', turned, add(spot, rotate(turned, [
            x,
            y + SLIP_OFF * (1 - score.fixed),
            0.01,
        ])));

        const holding: Arm = {
            curls: [
                [4, 12, 10, 0],
                [6, 10, 6, 0],
                [6, 11, 7, 0],
                [7, 12, 8, 0],
                [9, 14, 9, 0],
            ],
            palm: leader.toward(at(turned, 2)),
            place: leader.near(add(spot, rotate(turned, [-0.35, -1.86, -0.16]))),
            pole: leader.toward([-0.3, -1, -0.4]),
            spread: 6,
            thumb: [62, -12],
            way: leader.toward(rotate(turned, normalize([0.12, 1, 0]))),
        };

        return mix_arms(waving, holding, smooth(0, 0.4, held));
    }

    private read_look(): Look {
        const { lit, near } = this;
        assert(lit >= 0, 'the light share of the band is negative');
        assert(near >= 0, 'the closeness of the camera is negative');

        const lamp = mix_vector(LAMP_LEADER, LAMP_BAND, smooth(0, 1, lit));

        return {
            ...LOOK,
            lamp: mix_vector(lamp, LAMP_CLOSE, near),
            lamp_goal: mix_vector(LAMP_GOAL, LAMP_GOAL_BAND, smooth(0, 1, lit)),
        };
    }

    private read_right(score: Score): Arm {
        assert(score.strikes.length === 2, 'the score does not have strikes for 2 hands');

        const { leader } = this;
        const shoulder: Vector = [-0.1, 14.2, 1.6];
        const { inward, place, way } = read_swing(score, shoulder, GOALS);
        const spot = add(PODIUM, place);
        this.cast.pin('baton', aim(way, VECTOR_UP), VECTOR_ZERO, spot);

        const holding = leader.hold('Right', this.cast.read_grip('baton'), {
            inward: leader.toward(inward),
            place: leader.near(spot),
            way: leader.toward(way),
        });

        return { ...holding, pole: leader.toward([-0.35, -0.85, 0.55]) };
    }

    private show(score: Score, started: number): void {
        assert(score.ticks.length === STAFFS, 'the number of ticks is incorrect');
        assert(started >= 0, 'the scene time is negative');

        const grown = smooth(0.4, 3.2, started);
        const bright = this.light.reduce((sum, light) => sum + light, 0) / PLAYERS;
        this.cast.level('leader', { grown, light: mix(1, 0.8, score.rest) });
        this.cast.level('baton', { even: 1, grown, light: 1.15 });
        this.cast.level('podium', { grown, light: 0.62 });
        this.cast.level('riser', { grown, light: 0.55 });
        this.cast.level('boards', { grown, light: mix(0.45, 0.85, bright) });
        this.cast.level('data', { grown: smooth(1.4, 4.4, started), light: mix(0.7, 1, bright) });

        this.cast.level('title', read_title(this.title));

        for (const group of ['page', 'staffs', 'notes']) this.cast.level(group, { light: 1 });

        for (const [staff, ticked] of score.ticks.entries()) {
            this.cast.level(`tick_${staff}`, {
                cover: ticked > 0.01 ? 1 : 0,
                grown: ticked,
                light: 1.2,
            });
        }

        this.cast.level('slip_bad', { cover: score.fixed > 0.5 ? 0 : 1, light: 1.3 });
        this.cast.level('slip_good', { cover: score.fixed > 0.5 ? 1 : 0, light: 1 });
    }
}

function read_vector([x = 0, y = 0, z = 0]: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the position is not finite');

    return [x, y, z];
}
