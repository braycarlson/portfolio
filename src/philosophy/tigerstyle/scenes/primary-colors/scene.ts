import { assert } from '@/assert';
import { clamp, ease, mix, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    scale,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Pair,
    type Vector,
} from '@/philosophy/engine/vector';
import { Bassist } from '../../band/bassist';
import { Drummer } from '../../band/drummer';
import { BEAT, TUNES } from '../../band/groove';
import { read_hands, type Music } from '../../band/music';
import { Pianist } from '../../band/pianist';
import { Trumpeter } from '../../band/trumpeter';
import { aim, BASIS_STILL, rotate, tilt } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, type Arm, type Curl } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { follow } from '../../engine/path';
import { advance_title, read_title, TITLE_BLANK, type Title } from '../../engine/title';
import {
    ANSWER_LONG,
    ANSWERED_FROM,
    ANSWERS,
    BAND_TALL,
    BANDS,
    read_band,
    read_leaving,
    read_reply,
    read_tap,
    REPLIES_NONE,
    type Reply,
} from './answers';
import { ANSWERED, PLAYED } from './parts';
import { COLORS, FILLS, LINES, read_pen, read_share, type Pen } from './sketch';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const EMBER = read_hex('ff7a3c');
const HAND = aim([-0.670, 0.289, -0.684], [-0.529, -0.832, 0.166]);
const HOME: Pair = Object.freeze([2.35, -1.62] as const);
const SKETCH_QUICK = 6;
const STILLS = Object.freeze([13, 11, 9]);
const TAP_SPOT: Pair = Object.freeze([0.4, -1.45] as const);
const TITLE_PACE = Object.freeze({ erase: 0.5, write: 2.8 } as const);
const TONES = Object.freeze([3, 2, 1, 4] as const);

const TINTS = Object.freeze([
    read_hex('ff4d8d'),
    read_hex('ffd23f'),
    read_hex('3f6bff'),
    read_hex('2fd6c3'),
] as const);

const PALETTES = Object.freeze([
    read_tones(['ff4d8d', 'fff1d6', 'ff8fb6', 'ffb8d0', 'ff4d8d', 'ffb8d0', 'ff4d8d', 'ff7a3c']),
    read_tones(['ffd23f', 'fff1d6', 'ffb52e', 'ffe59a', 'fff1d6', 'fff1d6', 'ffd23f', 'ff7a3c']),
    read_tones(['3f6bff', 'fff1d6', '7fa0ff', 'b3c6ff', '3f6bff', '3f6bff', '3f6bff', 'ff7a3c']),
    read_tones(['2fd6c3', 'fff1d6', '1fb3a6', '6ff0dd', '8ad9cf', 'b8fff2', '2fd6c3', 'ff7a3c']),
] as const);

const LOOK = create_look({
    haze_deep: read_hex('1d1916'),
    haze_middle: read_hex('857a6e'),
    haze_pale: read_hex('fff4e2'),
    lamp: [2, 15, -32],
    lamp_goal: [1, 9, 12],
    shade_angle: 84,
    shade_goal: [0, 9, 0],
    smoke_back: read_hex('fff0dc', 1.5),
    tones: read_tones([
        'fff1d6',
        '3f6bff',
        'ffd23f',
        'ff4d8d',
        '2fd6c3',
        'b5a893',
        'ff9f45',
        'ffd9b8',
    ]),
});

const NEAR: Shot = Object.freeze({
    angle: 41,
    eye: [4.4, 14.6, 43],
    goal: [4.3, 5.7, 23],
    shift: [0, 0],
} as const);

const STAGE: Shot = Object.freeze({
    angle: 47,
    eye: [0.4, 16, 50],
    goal: [-0.8, 2.4, 0],
    shift: [0, 0],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...NEAR, angle: 15, goal: [6.6, 7.2, 31.6] },
    narrow: [
        { ...NEAR, angle: 64, goal: [6.0, 5.4, 23], shift: [0, 0.16] },
        { ...STAGE, angle: 90, shift: [0, 0.16] },
        { ...STAGE, angle: 90, shift: [0, 0.16] },
    ],
    opening: [3.4, 7.2],
    shots: [NEAR, STAGE, STAGE],
    sway: 0.5,
} as const);

interface Band {
    readonly bassist: Bassist;
    readonly drummer: Drummer;
    readonly pianist: Pianist;
    readonly trumpeter: Trumpeter;
}

interface Inks {
    readonly answers: Ink;
    readonly fills: Ink;
    readonly sketch: Ink;
}

interface Part {
    readonly energy: number;
    readonly fill: number;
    readonly grown: number;
    readonly light: number;
}

const PART_DARK: Part = Object.freeze({ energy: 0, fill: 0, grown: 0, light: 1 });

export class PrimaryColors implements Scene {
    public readonly peak = { fixed: 0.63, pixels: 1.06 };
    public readonly start = { fixed: 0.22, pixels: 0.68 };
    public readonly stills = STILLS;
    private readonly band: Band;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly inks: Inks;
    private readonly writer: Figure;
    private clock = 0;
    private nib: Vector = VECTOR_ZERO;
    private parts: readonly Part[] = Array.from({ length: COLORS }, () => PART_DARK);
    private replies: readonly Reply[] = REPLIES_NONE;
    private sketched = 0;
    private step = 0;
    private title: Title = TITLE_BLANK;
    private world = 0;

    private constructor(cast: Cast, band: Band, inks: Inks) {
        assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
        assert(Object.keys(band).length === COLORS, 'the number of players is incorrect');
        assert(inks.sketch !== null, 'the ink of the sketch is null');

        this.band = band;
        this.cast = cast;
        this.inks = inks;
        this.writer = new Figure(cast, 'writer_');
    }

    public static async load(library: Library): Promise<PrimaryColors> {
        assert(library !== null, 'the library is null');

        const [cast, bassist, drummer, pianist, trumpeter] = await Promise.all([
            library.load(layout, address),
            Bassist.load(library),
            Drummer.load(library),
            Pianist.load(library),
            Trumpeter.load(library),
        ]);
        const names = Array.from({ length: COLORS }, (_, index) => `color_${index}`);

        return new PrimaryColors(cast, { bassist, drummer, pianist, trumpeter }, {
            answers: library.ink('answers', { columns: 3, points: 60, strokes: BANDS }, names),
            fills: library.ink('fills', { points: 130, strokes: COLORS }, names),
            sketch: library.ink('sketch', { points: 40, strokes: LINES.length }, ['sketch']),
        });
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        if (now.step !== this.step) {
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.spent;
        this.sketched += now.spent * (this.step > 0 ? SKETCH_QUICK : 1);

        const wanted = now.started > 3.6 && this.step === 0;
        this.title = advance_title(this.title, TITLE_PACE, wanted, now.spent);
        this.replies = this.step === 2
            ? ANSWERS.map((answer) => read_reply(answer, this.clock))
            : this.replies.map((reply) => read_leaving(reply, now.spent));
        this.parts = this.parts.map((part, index) => this.advance(part, index, now));

        const players = this.play_band();
        this.pose_writer(this.read_hand());
        this.draw();
        this.show(now);

        const ember = this.cast.read_drawn('ember');

        return {
            casts: [this.cast, ...players.map(({ cast }) => cast)],
            clock: this.clock,
            front: 1,
            glows: [
                { halo: 0.05, place: ember, size: 0.10, tint: scale(EMBER, 0.6) },
                ...this.read_glows(),
            ],
            haze: smooth(0.2, 3.2, now.started),
            inks: [this.inks.fills, this.inks.sketch, this.inks.answers],
            look: LOOK,
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 0.9, from: ember, push: VECTOR_ZERO, size: 0.7 }],
            time: this.world,
        };
    }

    private advance(part: Part, index: number, now: Now): Part {
        assert(part.grown >= 0, 'the growth is negative');
        assert(index < COLORS, 'the color index is out of range');
        assert(now.spent >= 0, 'the elapsed time is negative');

        const { spent, step } = now;
        const line = at(FILLS, index);
        const lit = step === 1 ? this.clock > line.from + 0.35 : step === 2;
        const { heard, ready } = at(this.replies, index);
        const speaks = step === 2 ? heard : 1;
        const fill = step === 1 ? read_share(line, this.clock) : lit ? 1 : 0;
        const plays = lit && (step === 2 ? ready > 0 : this.clock > line.until + 0.2);

        return {
            energy: ease(part.energy, plays ? 1 : 0, 5, spent),
            fill: step === 1
                ? Math.max(fill, part.fill - spent * 4)
                : ease(part.fill, fill, 5, spent),
            grown: Math.min(1, Math.max(0, part.grown + (lit ? spent / 1.5 : -spent / 0.5))),
            light: ease(part.light, mix(0.26, 1, speaks), 9, spent),
        };
    }

    private draw(): void {
        const { answers, fills, sketch } = this.inks;
        fills.clear();
        sketch.clear();
        answers.clear();

        for (const [index, { fill }] of this.parts.entries()) {
            const { points } = at(FILLS, index);
            fills.level(`color_${index}`, { even: 1, light: 0.95 });

            if (fill < 0.01) continue;

            fills.lay({
                facing: VECTOR_UP,
                group: index,
                seed: 0.2 + index * 0.17,
                tone: at(TONES, index),
                width: 0.135,
            }, (share) => read_paper(follow(points, share * fill), 0.004));
        }

        sketch.level('sketch', { even: 1, light: 1 });

        for (const [index, line] of LINES.entries()) {
            const drawn = read_share(line, this.sketched);

            if (drawn < 0.02) continue;

            sketch.lay({
                facing: VECTOR_UP,
                group: 0,
                seed: 0.13 + index * 0.061,
                tone: 0,
                width: 0.062,
            }, (share) => read_paper(follow(line.points, share * drawn), 0.012));
        }

        this.draw_answers();
    }

    private draw_answers(): void {
        assert(this.replies.length === COLORS, 'the number of replies is incorrect');

        for (const [index, { gone, reach }] of this.replies.entries()) {
            const { spots, wide } = at(ANSWERS, index);
            this.inks.answers.level(`color_${index}`, {
                even: 0.35,
                light: 0.62,
                slide: gone * BAND_TALL - this.world * 5,
            });

            if (reach < 0.02) continue;
            if (gone > 0.98) continue;

            for (const [band, spot] of spots.entries()) {
                const uneven = reach ** (1 + 0.35 * Math.sin(spot * 5.1));

                this.inks.answers.lay({
                    facing: [0, 0, 1],
                    group: index,
                    seed: (0.31 + index * 0.13 + band * 0.27) % 1,
                    tone: at(TONES, index),
                    width: wide * (1 + 0.10 * Math.sin(spot * 9.7)),
                }, (share) => read_band(spot, mix(gone, 1, share) * uneven, this.world));
            }
        }
    }

    private play_band(): readonly (Bassist | Drummer | Pianist | Trumpeter)[] {
        const { bassist, drummer, pianist, trumpeter } = this.band;
        pianist.cast.put([-31.05, layout.stage, -1.5], 82);
        bassist.cast.put([-8.4, layout.stage, -1.5], 4);
        trumpeter.cast.put([3.2, layout.stage, 0.6], 66);
        drummer.cast.put([23.2, layout.stage, -2.5], -12);

        const players = [pianist, bassist, trumpeter, drummer];

        for (const [index, { cast }] of players.entries()) cast.dye(at(PALETTES, index));

        const is_asked = this.step === 2;
        const { bass, piano, trumpet } = is_asked ? ANSWERED : PLAYED;
        const time = is_asked ? this.clock - ANSWERED_FROM : this.world;
        const hands = this.read_music(3);
        const round = (time + ANSWER_LONG) % ANSWER_LONG;
        pianist.play(this.read_music(0), { hands: piano, time });
        bassist.play(this.read_music(1), { line: bass, time });
        trumpeter.play(this.read_music(2), { line: trumpet, time });

        drummer.play({ ...hands, beat: is_asked ? round / BEAT : hands.beat }, {
            hands: read_hands(hands.energy),
            look: 0,
            raised: 0,
            tread: 1,
            tune: at(TUNES, is_asked ? 3 : 2),
        });

        return players;
    }

    private pose_writer({ lifted, place }: Pen): void {
        assert(lifted >= 0, 'the pen height is negative');
        assert(place.length === 2, 'the pen position does not have 2 coordinates');

        const { writer } = this;
        this.cast.move('world', BASIS_STILL, VECTOR_ZERO);
        this.nib = read_paper([place[0], place[1], 0], 0.02 + lifted);

        const { curls, nib, thumb, way: along } = layout.pen;
        const pointed = rotate(HAND, read_vector(along));
        this.cast.pin('pen', aim(pointed, VECTOR_UP), VECTOR_ZERO, this.nib);

        const follows: Vector = [this.nib[0] - 7, 0, this.nib[2] - 32];
        writer.put(add([9.4, -3.2, 36.6], scale(follows, 0.45)), 180);

        const arm: Arm = {
            curls: curls.map(([a = 0, b = 0, c = 0, d = 0]): Curl => [a, b, c, d]),
            palm: writer.toward(HAND[1]),
            place: writer.near(subtract(this.nib, rotate(HAND, read_vector(nib)))),
            pole: writer.toward([0.6, -1, 0.5]),
            spread: 0,
            thumb: [at(thumb, 0), at(thumb, 1)],
            way: writer.toward(HAND[0]),
        };
        const leg = { ankle: [0, 0.9, 0] as const, pole: [0, 0, 1] as const, toes: 0, yaw: 0 };

        writer.pose({
            arms: { Left: arm, Right: arm },
            chest: [tilt(6), tilt(6), tilt(6)],
            head: [BASIS_STILL, BASIS_STILL, BASIS_STILL],
            hips: BASIS_STILL,
            legs: { Left: leg, Right: leg },
            place: writer.rest('Hips'),
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
    }

    private read_glows(): readonly Glow[] {
        const { bassist, drummer, pianist, trumpeter } = this.band;
        const players = [pianist, bassist, trumpeter, drummer];

        return this.parts.map(({ energy, grown, light }, index): Glow => ({
            halo: 1,
            place: add(at(players, index).read_sound(), [0, 2, -3]),
            size: index === 0 ? 9 : 7,
            tint: scale(at(TINTS, index), 0.045 * grown * light * (0.5 + energy * 0.5)),
        }));
    }

    private read_hand(): Pen {
        if (this.step === 0) return read_pen(LINES, this.sketched, HOME);

        if (this.step === 1) return read_pen(FILLS, this.clock, HOME);

        const share = smooth(0, 0.6, this.clock);

        return {
            lifted: read_tap(this.clock),
            place: [mix(HOME[0], TAP_SPOT[0], share), mix(HOME[1], TAP_SPOT[1], share)],
        };
    }

    private read_music(index: number): Music {
        assert(index < COLORS, 'the color index is out of range');

        const { energy, grown, light } = at(this.parts, index);

        return { beat: this.world / BEAT, energy, grown, light, time: this.world };
    }

    private show({ started, step }: Now): void {
        assert(started >= 0, 'the scene time is negative');
        assert(step === this.step, 'the step differs from the current step');

        this.cast.level('title', read_title(this.title));

        for (const [index, { grown, light }] of this.parts.entries()) {
            const swapped = at(this.replies, index).written * 2 - 1;
            this.cast.level(`word_${index}`, {
                cover: swapped < 0 ? 1 : 0,
                grown: grown * clamp(-swapped, 0, 1),
                light: Math.max(0.5, light),
            });
            this.cast.level(`wait_${index}`, {
                cover: swapped > 0 ? 1 : 0,
                grown: clamp(swapped, 0, 1),
                light: 1.1,
            });
        }

        for (const group of ['glass', 'napkin', 'pen', 'riser', 'table', 'tray', 'writer']) {
            this.cast.level(group, { light: group === 'riser' ? 0.55 : 0.9 });
        }

        this.cast.level('shine', { light: 0.35 });
    }
}

function read_vector([x = 0, y = 0, z = 0]: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the vector is not finite');

    return [x, y, z];
}

function read_paper([x, y]: Vector, high: number): Vector {
    assert(Number.isFinite(x + y), 'the position is not finite');
    assert(high >= 0, 'the pen height is negative');

    const { away, place, right } = layout.napkin;
    const [a = 0, b = 0, c = 0] = place;

    return [
        a + at(right, 0) * x + at(away, 0) * y,
        b + high,
        c + at(right, 2) * x + at(away, 2) * y,
    ];
}
