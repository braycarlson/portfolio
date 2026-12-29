import { assert } from '@/assert';
import { ease, mix, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    cross,
    is_vector,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL, spin, turn } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { survey, type Road } from '../../engine/path';
import { Couple } from './dance';
import {
    paint_line,
    paint_thread,
    PHRASE,
    read_bend,
    read_dash,
    type Dash,
    type Thread,
    type Words,
} from './sound';
import { Travel } from './travel';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import deck_address from './deck.bin?url';
import deck_layout from './deck.json';
import pair_address from './pair.bin?url';
import pair_layout from './pair.json';

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const CIRCLED: Vector = Object.freeze([14.6, 0, 1.5] as const);
const CORAL = read_hex('ff6a52');
const EAR_HIGH = 14.5;
const EAR_OUT = 2.7;
const EMBER = read_hex('ff7a3c');
const HEARS = 7.4;
const HEARS_LONG = 1.6;
const IDLE = 0.4;
const MACHINES = Object.freeze(['second', 'third'] as const);
const NEEDLE = read_vector(deck_layout.spots.needle.place);
const PIVOT = read_vector(deck_layout.pivot);
const PLATE = read_vector(deck_layout.plate);
const LINE_NONE: Dash = Object.freeze({ from: 0, to: 0 });
const QUICK = 36;
const QUICK_AWAY = 230;
const STILLS = Object.freeze([8.5, 18, 20]);
const UP: Vector = Object.freeze([0, 1, 0] as const);

const LOOK = create_look({
    haze_deep: read_hex('1c0628'),
    haze_middle: read_hex('8a2a86'),
    haze_pale: read_hex('ffb9a0'),
    lamp: [5, 22, -28],
    lamp_goal: [4, 10, 14],
    shade_angle: 78,
    shade_goal: [8, 10, -4],
    smoke_back: read_hex('ffd9e6', 1.4),
    tones: read_tones([
        'fff0dc',
        'b79cff',
        'ff6a52',
        '6a45c8',
        'ffc24a',
        'ff9c86',
        '5b4a86',
        '08040e',
    ]),
});

const TONES_PAIR = read_tones([
    'b79cff',
    'fff0dc',
    'ff6a52',
    'ffcfb4',
    'ffc24a',
    '6a45c8',
    'ff4d4d',
    'ff7a3c',
]);

const DECK: Shot = Object.freeze({
    angle: 27.5,
    eye: [3, 19, 46],
    goal: [1.7, 14.2, 1],
    shift: [0, 0],
} as const);

const CHAIN: Shot = Object.freeze({
    angle: 30,
    eye: [-2, 20, 58],
    goal: [3.9, 11.4, 0],
    shift: [0, 0],
} as const);

const ROOM: Shot = Object.freeze({
    angle: 31,
    eye: [3, 17, 49.5],
    goal: [2.5, 11.8, 1.5],
    shift: [0, 0],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 25, eye: [3.5, 17.5, 15], goal: [-0.6, 10.2, 0.6], shift: [0, 0] },
    narrow: [
        { ...DECK, angle: 42, goal: [7.2, 12.6, 1], shift: [0, 0.2] },
        { ...CHAIN, angle: 47, goal: [12.2, 11, 0], shift: [0, 0.2] },
        { ...ROOM, angle: 45, goal: [9.7, 11.4, 0], shift: [0, 0.2] },
    ],
    opening: [3.2, 6.4],
    shots: [DECK, CHAIN, ROOM],
    sway: 0.9,
} as const);

const THREADS: readonly Thread[] = Object.freeze([
    { dim: 1, group: 0, high: 0.42, tone: 0, width: 0.62 },
    { dim: 0.8, group: 1, high: 0.30, tone: 5, width: 0.34 },
    { dim: 0.7, group: 2, high: 0.16, tone: 1, width: 0.16 },
]);

const THREAD_GROUPS = Object.freeze(['first', 'second', 'third'] as const);

const TIMES = Object.freeze([
    Object.freeze([0.2, 2.3, 7.5] as const),
    Object.freeze([3.4, 2.1, 6.5] as const),
    Object.freeze([6.2, 1.8, 5.5] as const),
] as const);

export class ZeroCopy implements Scene {
    public readonly peak = { fixed: 0.41, pixels: 0.81 };
    public readonly start = { fixed: 0.09, pixels: 0.44 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly couple: Couple;
    private readonly deck: Cast;
    private readonly line: Ink;
    private readonly thread: Ink;
    private readonly threads: readonly Road[];
    private readonly travel = new Travel();
    private readonly words: Readonly<Record<'one' | 'two', Words>>;
    private called = false;
    private clock = 0;
    private leaving: Dash = LINE_NONE;
    private near = 0;
    private step = 0;
    private turned = 0;
    private written: Dash = LINE_NONE;
    private wrote: Words;
    private world = 0;

    private constructor(deck: Cast, pair: Cast, inks: readonly [Ink, Ink]) {
        assert(deck.layout.bones.length > 1, 'the deck has fewer than 2 bones');
        assert(pair.layout.rigs?.length === 2, 'the pair does not have 2 rigs');
        assert(inks.length === 2, 'the scene does not have 2 inks');

        this.deck = deck;
        this.couple = new Couple(pair, this.travel.read());
        [this.line, this.thread] = inks;
        this.threads = read_threads();
        this.words = Object.freeze({
            one: read_words(deck_layout.one, deck_layout.one_marks),
            two: read_words(deck_layout.two, deck_layout.two_marks),
        });
        this.wrote = this.words.two;
    }

    public static async load(library: Library): Promise<ZeroCopy> {
        assert(library !== null, 'the library is null');

        const [deck, pair] = await Promise.all([
            library.load(deck_layout, deck_address),
            library.load(pair_layout, pair_address),
        ]);
        const line = library.ink('line', { points: 820, strokes: 2 }, ['line']);
        const thread = library.ink('thread', { points: 96, strokes: 3 }, THREAD_GROUPS);

        return new ZeroCopy(deck, pair, [line, thread]);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { couple, deck, travel } = this;
        const { spent, started } = now;

        if (now.step !== this.step) {
            this.wrote = this.step === 2 ? this.words.one : this.words.two;
            this.leaving = this.written;
            this.step = now.step;
            this.clock = 0;
            this.written = LINE_NONE;
        }

        this.world += spent;
        this.called = travel.is_clear() ? this.step === 1 : this.called;
        this.near = ease(this.near, this.called ? 1 : 0, 3.2, spent);
        this.clock += this.is_playing(started) ? spent : 0;
        this.dance(now);
        const stays = this.step === 2 ? 1 - travel.read_closeness() : 0;
        const shot = this.camera.advance(now, { angle: 0, eye: VECTOR_ZERO, stays });
        this.play_deck(started);
        this.paint(now, shot.eye);

        const ember = deck.read_drawn('ember');

        return {
            casts: [deck, couple.cast],
            clock: this.clock,
            front: 1,
            glows: [
                {
                    halo: 0.05,
                    place: ember,
                    size: 0.10,
                    tint: scale(EMBER, 0.6 * smooth(4.4, 5.6, started)),
                },
                ...this.read_glows(started),
            ],
            haze: smooth(0.4, 3.4, started),
            inks: [this.line, this.thread],
            look: LOOK,
            passed: spent,
            shot,
            smokes: [{ breath: 0.8, from: ember, push: VECTOR_ZERO }],
            time: this.world,
        };
    }

    private dance({ spent, started }: Now): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');

        const { clock, couple, step, travel } = this;
        travel.advance(spent, step === 2 && clock > 0);
        couple.play(spent, this.read_pace(), (ahead) => travel.read(ahead));
        couple.cast.dye(TONES_PAIR);
        const light = mix(0.55, 1, travel.read_closeness());

        for (const group of couple.cast.layout.groups) {
            couple.cast.level(group, { grown: smooth(0.2, 2.6, started), light });
        }
    }

    private is_playing(started: number): boolean {
        assert(started >= 0, 'the scene time is negative');
        assert(this.clock >= 0, 'the clock is negative');

        if (started <= 3) return false;

        return this.step !== 1 || this.called;
    }

    private is_writing(started: number): boolean {
        assert(started >= 0, 'the scene time is negative');
        assert(this.written.to >= 0, 'the end of the written line is negative');

        if (started <= 3.4) return false;
        if (this.step === 0) return this.travel.is_aside();

        return this.step === 2;
    }

    private paint({ spent, started }: Now, eye: Vector): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(is_vector(eye), 'the eye position is not a valid vector');

        const { clock, leaving, line, step, thread, threads, travel, world, wrote } = this;
        const { one, two } = this.words;
        const moment = { eye, pull: VECTOR_ZERO, time: world };
        const { place } = travel.read();
        const pull = subtract(place, CIRCLED);
        const words = step === 2 ? one : two;
        const waits = step === 0 && !travel.is_aside();
        const flows = this.is_writing(started);
        this.written = { from: 0, to: this.written.to + (flows ? spent * QUICK : 0) };
        this.leaving = { ...leaving, from: leaving.from + spent * (waits ? QUICK : QUICK_AWAY) };
        line.clear();

        for (const [heard, dash] of [[words, this.written], [wrote, this.leaving]] as const) {
            paint_line(line, heard, dash, heard === one ? { ...moment, pull } : moment);
        }

        thread.clear();

        if (step !== 1) return;

        for (const [index, way] of [...threads, read_last(place)].entries()) {
            const [starts, long, pace] = at(TIMES, index);
            const { dim, group } = at(THREADS, index);
            thread.level(at(THREAD_GROUPS, group), { light: dim });
            const dash = read_dash(clock, starts, long, pace);
            paint_thread(thread, way, at(THREADS, index), dash, moment);
        }
    }

    private play_deck(started: number): void {
        assert(started >= 0, 'the scene time is negative');

        const { clock, deck, near, world } = this;
        this.turned = world * 150 % 360;
        deck.put(VECTOR_ZERO, 0);
        deck.dye(LOOK.tones);
        deck.pin('record', spin(UP, -this.turned), PLATE, PLATE);

        const out = 1 - smooth(1.5, 2.6, started);
        const high = 1 - smooth(2.6, 3.0, started);
        const across = normalize(cross(subtract(NEEDLE, PIVOT), UP));
        const ride = read_groove(this.turned) * 1.75 * (1 - high);
        const swung = turn(spin(UP, 27 * out + ride), spin(across, 9 * high));
        deck.pin('arm', swung, PIVOT, PIVOT);

        for (const [index, name] of MACHINES.entries()) {
            const gone = (1 - near) * (46 + index * 14);
            const shift: Vector = near > 0.004 ? [gone, 0, 0] : AWAY;
            const [starts, long] = [2.0 + index * 2.8, 2.2];
            const late = clock % PHRASE - starts;
            const runs = smooth(0, 0.4, late) * (1 - smooth(long, long + 0.6, late));
            const disc = `${name}_disc`;
            const centre = read_vector(deck_layout.discs[name]);
            deck.move(name, BASIS_STILL, shift);
            deck.pin(disc, spin(UP, -world * 40 - runs * late * 240), centre, add(centre, shift));
            deck.level(name, { grown: 1, light: mix(0.75, 1, runs) });
        }

        for (const group of ['arm', 'ashtray', 'cabinet', 'groove', 'horn', 'record']) {
            deck.level(group, { grown: smooth(0.2, 2.6, started) });
        }

        deck.level('lead', { grown: smooth(2.9, 3.3, started) });
        deck.level('climb', { grown: smooth(3.2, 3.8, started) });
    }

    private read_glows(started: number): readonly Glow[] {
        assert(started >= 0, 'the scene time is negative');

        const sings = this.step === 1 ? 1 - smooth(1.4, 2.0, this.clock % PHRASE) : 1;
        const beat = 0.75 + 0.25 * Math.sin(this.world * 9.7);

        return [{
            halo: 0.5,
            place: read_vector(deck_layout.throat),
            size: 2.6,
            tint: scale(CORAL, 0.22 * sings * beat * smooth(3.4, 4.4, started)),
        }];
    }

    private read_pace(): number {
        const { clock, couple, step, travel } = this;
        assert(clock >= 0, 'the clock is negative');

        if (step === 2) return clock > 0 ? couple.read_pace(clock) : IDLE;
        if (travel.is_on_the_way()) return 1;

        const heard = clock % PHRASE - HEARS;

        return Math.abs(heard - HEARS_LONG / 2) < HEARS_LONG / 2 ? 1 : IDLE;
    }
}

function read_groove(turned: number): number {
    assert(Number.isFinite(turned), 'the angle of the record is not finite');

    const angle = Math.atan2(NEEDLE[0], NEEDLE[2]) + turned * Math.PI / 180;
    const wave = 0.55 * Math.sin(11 * angle)
        + 0.30 * Math.sin(17 * angle + 1.1)
        + 0.24 * Math.sin(5 * angle + 0.4);
    assert(Math.abs(wave) < 2, 'the wave offset is not between -2 and 2');

    return wave;
}

function read_last(place: Vector): Road {
    assert(is_vector(place), 'the position of the couple is not a valid vector');

    const { third_out: out, third_out_way: way } = deck_layout.ports;
    const from = read_vector(out);
    const [x, , z] = normalize(subtract(from, add(place, [0, from[1], 0])));

    return survey(read_bend(
        from,
        add(scale(read_vector(way), 4), [2, 6, 0]),
        add(place, [x * EAR_OUT, EAR_HIGH, z * EAR_OUT]),
        [-3, 7, 2],
    ), 90);
}

function read_threads(): readonly Road[] {
    const { mouth, ports } = deck_layout;
    assert(ports.second_in.length === 3, 'the second port does not have 3 coordinates');
    assert(ports.third_in.length === 3, 'the third port does not have 3 coordinates');

    return [
        read_bend(
            read_vector(mouth),
            [4, 6.5, 5],
            read_vector(ports.second_in),
            add(scale(read_vector(ports.second_in_way), 5), [-1, 7, 0]),
        ),
        read_bend(
            read_vector(ports.second_out),
            add(scale(read_vector(ports.second_out_way), 5), [2, 7, 0]),
            read_vector(ports.third_in),
            add(scale(read_vector(ports.third_in_way), 5), [-1, 7, 0]),
        ),
    ].map((points) => survey(points, 90));
}

function read_words(places: readonly (readonly number[])[], marks: readonly number[]): Words {
    assert(places.length > 1, 'the line has fewer than 2 points');
    assert(marks.length === 2, 'the words do not have 2 marks');

    return {
        first: at(marks, 0),
        last: at(marks, 1),
        road: survey(places.map(read_vector), places.length),
    };
}

function read_vector([x = 0, y = 0, z = 0]: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the position is not finite');

    return [x, y, z];
}
