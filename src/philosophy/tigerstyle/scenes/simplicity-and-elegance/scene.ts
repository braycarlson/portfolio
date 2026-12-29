import { assert } from '@/assert';
import { clamp, ease, mix, smooth } from '@/philosophy/engine/easing';
import { add, at, scale, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { BEAT, read_part } from './parts';
import { Shed, SHED_GROUPS, SHED_POINTS, SHED_POINTS_FAR, type Fall } from './shed';
import { read_strike, Singer } from './singer';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import cast_address from './cast.bin?url';
import cast_layout from './cast.json';

export const SNAP_FIRST = 1.0;

const CREAM = read_hex('fff0dc');
const CURTAIN = 5;
const DRAWN = Object.freeze(['gown', 'her', 'mic', 'profile'] as const);
const DRESS_QUICK = 3;
const DRESS_SECONDS = 2.8;
const FACING: Vector = Object.freeze([0, 0, 1] as const);
const GOLD = read_hex('ffc24a');
const FALLEN = 24;
const HIGH = 27;
const HOIST_SECONDS = 0.9;
const LIGHTS = 0;
const LIGHTS_OUT = 0.3;
const RAYS = 5;
const RAY_LONG = 0.24;
const STILLS = Object.freeze([6, 5.15, 7]);
const SWEEP_SECONDS = 0.31;

const FALLS: readonly Fall[] = Object.freeze([
    {
        bend: 0,
        coil: 60,
        drag: 1.2,
        flutter: 8,
        late: 0.35,
        pile: 0.3,
        push: [0, 2, 2],
        smooth: 0.03,
        tumble: 2,
    },
    {
        bend: 0.5,
        coil: 0,
        drag: 3.6,
        flutter: 40,
        late: 0.7,
        pile: 0.8,
        push: [2, 7, 2],
        smooth: 0,
        tumble: 3.4,
    },
    {
        bend: 0.5,
        coil: 0,
        drag: 3.2,
        flutter: 32,
        late: 0.6,
        pile: 0.9,
        push: [-2, 4, 5],
        smooth: 0,
        tumble: 3,
    },
    {
        bend: 0.4,
        coil: 0,
        drag: 2.6,
        flutter: 22,
        late: 0.55,
        pile: 0.9,
        push: [0, 2, 7],
        smooth: 0,
        tumble: 2.4,
    },
    {
        bend: 0.6,
        coil: 0,
        drag: 1,
        flutter: 6,
        late: 0.6,
        pile: 0.3,
        push: [2, 3, 3],
        smooth: 0,
        tumble: 2,
    },
    {
        bend: 0,
        coil: 190,
        drag: 0.9,
        flutter: 3,
        late: 0.22,
        pile: 0.5,
        push: [0, 0, 0],
        smooth: 0.012,
        tumble: 0.1,
    },
]);

const LIGHT = Object.freeze([1, 1, 1, 1, 0.95, 0.5]);
const DRESSED = Object.freeze([0.18, 0.62, 0.5, 0.36, 0.26, 0]);

const LOOK = create_look({
    haze_deep: read_hex('030720'),
    haze_middle: read_hex('163a92'),
    haze_pale: read_hex('a8ceff'),
    lamp: [5.7, 17.2, -26],
    lamp_goal: [2, 10, 14],
    tones: read_tones([
        'fff0dc',
        'ff3b4e',
        'ff6a52',
        'ffc24a',
        '6ff0c0',
        'ff8fc4',
        'a07bff',
        'c0303c',
    ]),
});

const FULL: Shot = Object.freeze({
    angle: 23,
    eye: [0, 13, 52],
    goal: [-1.6, 13.4, 0],
    shift: [0, 0],
} as const);

const WIDE: Shot = Object.freeze({
    angle: 25.5,
    eye: [0, 12.5, 56],
    goal: [-1.4, 10.4, 0],
    shift: [0, 0],
} as const);

const NEAR: Shot = Object.freeze({
    angle: 13,
    eye: [0, 13.4, 46],
    goal: [-0.6, 13, 0],
    shift: [0, 0],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { ...FULL, angle: 14, goal: [1.6, 14.6, 0] },
    narrow: [
        { ...FULL, angle: 44, goal: [-3.7, 12.6, 0], shift: [0, 0.2] },
        { ...WIDE, angle: 44, goal: [-2.5, 10.2, 0], shift: [0, 0.2] },
        { ...NEAR, angle: 28, goal: [-1.6, 13.6, 0], shift: [0, 0.16] },
    ],
    opening: [1.4, 4.4],
    shots: [FULL, WIDE, NEAR],
    sway: 0.8,
} as const);

export class SimplicityAndElegance implements Scene {
    public readonly peak = { fixed: 0.18, pixels: 1.59 };
    public readonly start = { fixed: 0.1, pixels: 0.58 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly dressed: number[] = FALLS.map(() => 0);
    private readonly sheds: readonly Shed[];
    private readonly singer: Singer;
    private readonly sparks: Ink;
    private closed = 1;
    private kept = 1;
    private opens = 0;
    private out = 0;
    private plain = 0;
    private snaps = 0;
    private world = 0;

    private constructor(cast: Cast, sheds: readonly Shed[], sparks: Ink) {
        assert(cast.layout.bones.length > 1, 'the cast has fewer than 2 bones');
        assert(sheds.length === FALLS.length, 'the numbers of sheds and falls differ');
        assert(sparks !== null, 'the ink of the sparks is null');

        this.cast = cast;
        this.sheds = sheds;
        this.singer = new Singer(cast);
        this.sparks = sparks;
    }

    public static async load(library: Library): Promise<SimplicityAndElegance> {
        assert(library !== null, 'the library is null');

        const cast = await library.load(cast_layout, cast_address);

        const sheds = FALLS.map((fall, index) => {
            const group = `drop${index}`;

            const ink = library.ink(`shed${index}`, {
                points: SHED_POINTS,
                points_far: fall.coil > 0 ? SHED_POINTS : SHED_POINTS_FAR,
                strokes: cast.read_strokes(group).length,
            }, SHED_GROUPS);

            return new Shed(cast, group, ink, fall);
        });

        const sparks = library.ink('sparks', { points: 8, strokes: RAYS }, ['spark']);

        return new SimplicityAndElegance(cast, sheds, sparks);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'the elapsed time is negative');
        assert(now.step < STILLS.length, 'the step index is out of range');

        const { cast } = this;
        const { since, spent, started, step } = now;
        this.world += spent;
        this.opens = ease(this.opens, step === 2 ? 1 : 0, 2.4, spent);
        this.plain = step === 2 ? smooth(0.9, 3.4, since) : 0;
        this.snaps = ease(this.snaps, step === 1 ? 1 : 0, 6, spent);

        const late = read_late(since);
        cast.dye(LOOK.tones);
        cast.put(VECTOR_ZERO, 0);
        cast.move('world', BASIS_STILL, VECTOR_ZERO);
        this.singer.play(
            this.world,
            { late, opens: this.opens, snaps: this.snaps },
            read_part(step, since, this.world),
        );
        this.undress(now);
        this.dress(spent, started, step);
        this.paint(started);
        this.spark(late);

        return {
            casts: [cast],
            clock: now.since,
            front: 1,
            glows: this.read_glows(late),
            haze: smooth(0.2, 2, started),
            inks: [...this.sheds.map(({ ink }) => ink).reverse(), this.sparks],
            look: LOOK,
            passed: spent,
            shot: this.camera.advance(now),
            smokes: [],
            time: this.world,
        };
    }

    private dress(spent: number, started: number, step: number): void {
        assert(spent >= 0, 'the elapsed time is negative');
        assert(started >= 0, 'the scene time is negative');
        assert(step >= 0, 'the step index is negative');

        const fallen = this.sheds.some(({ loose }) => loose);
        const hung = started > 0.7 && this.closed === 1;
        const pace = (hung ? 1 : 0) * (step > 0 ? DRESS_QUICK : 1);
        const swept = step === 0 && fallen ? -spent : spent;
        this.kept = clamp(this.kept + swept / SWEEP_SECONDS, 0, 1);

        if (this.kept === 0) this.restore();

        for (const [index, shed] of this.sheds.entries()) {
            const drawn = at(this.dressed, index) + pace * spent / DRESS_SECONDS;
            this.dressed[index] = shed.loose ? 0 : Math.min(1, drawn);
        }

        if (step > 0) return;
        if (fallen) return;

        this.closed = Math.min(1, this.closed + spent / HOIST_SECONDS);
        this.out = ease(this.out, 0, 3, spent);
    }

    private paint(started: number): void {
        assert(started >= 0, 'the scene time is negative');

        const { cast, dressed, kept, plain, sheds } = this;
        const drawn = smooth(0.1, 1.8, started);
        const curtain = at(sheds, CURTAIN);
        const hoisted = smooth(0, 1, this.closed);
        const open = curtain.loose ? curtain.read_fallen() / FALLEN : 1 - hoisted;
        cast.move('drape', BASIS_STILL, [0, -HIGH * Math.min(1, open), 0]);

        for (const group of DRAWN) cast.level(group, { cover: 1, grown: drawn, light: 1 });

        cast.level('front', { cover: 0 });
        cast.level('title', { cover: plain > 0 ? 1 : 0, grown: plain });

        for (const [index, shed] of sheds.entries()) {
            const starts = at(DRESSED, index);
            const dimmed = index === LIGHTS ? mix(1, LIGHTS_OUT, this.out) : 1;
            const grown = smooth(starts, starts + 0.38, at(dressed, index));
            shed.show(at(LIGHT, index) * dimmed, grown, kept);
        }
    }

    private read_glows(late: number): readonly Glow[] {
        assert(Number.isFinite(late), 'the delay is not finite');

        const { cast, dressed, out, snaps, world } = this;
        const lit = smooth(0.4, 0.7, at(dressed, LIGHTS)) * (1 - out);

        const bulbs = cast_layout.bulbs.map(([x = 0, y = 0, z = 0], index): Glow => ({
            halo: 0.25,
            place: [x, y, z],
            size: 1.1,
            tint: scale(GOLD, lit * (0.13 + 0.05 * Math.sin(world * 3.1 + index * 2.4))),
        }));

        return [...bulbs, {
            halo: 0.3,
            place: cast.read_drawn('snap'),
            size: 0.7,
            tint: scale(CREAM, snaps * read_strike(late) * 0.35),
        }];
    }

    private restore(): void {
        const { sheds } = this;
        assert(this.kept === 0, 'the fallen paint is still visible');

        if (at(sheds, CURTAIN).loose) this.closed = 0;

        for (const shed of sheds) shed.restore();

        this.kept = 1;
    }

    private spark(late: number): void {
        assert(Number.isFinite(late), 'the delay is not finite');

        const { cast, snaps, sparks } = this;
        sparks.clear();

        if (snaps < 0.5) return;

        if (late < 0) return;

        if (late > RAY_LONG) return;

        const share = late / RAY_LONG;
        const place = cast.read_drawn('snap');

        for (let ray = 0; ray < RAYS; ray += 1) {
            const angle = (20 + ray * 38) * Math.PI / 180;
            const way: Vector = [Math.cos(angle), Math.sin(angle), 0.2];
            const from = 0.45 + share * 0.5;
            const to = from + 0.5 * Math.sin(Math.PI * Math.min(1, share + 0.25));
            const stroke = {
                facing: FACING,
                group: 0,
                seed: ray * 0.17 + 0.1,
                tone: 0,
                width: 0.12 * (1 - share),
            };
            sparks.lay(stroke, (along) => add(place, scale(way, from + (to - from) * along)));
        }
    }

    private undress({ since, spent, step }: Now): void {
        assert(since >= 0, 'the elapsed time is negative');
        assert(spent >= 0, 'the elapsed time is negative');
        assert(step >= 0, 'the step index is negative');

        const { sheds } = this;

        for (const [index, shed] of sheds.entries()) {
            shed.advance(spent);

            if (step === 0) continue;

            const when = step === 1 ? SNAP_FIRST + index * BEAT : 0.15 + index * 0.12;

            if (since < when) continue;

            if (shed.loose) continue;

            shed.release();
        }

        if (at(sheds, LIGHTS).loose) this.out = ease(this.out, 1, 7, spent);
    }
}

function read_late(since: number): number {
    assert(since >= 0, 'the elapsed time is negative');

    const beat = Math.max(0, Math.round((since - SNAP_FIRST) / BEAT));
    const late = since - SNAP_FIRST - beat * BEAT;
    assert(late <= BEAT, 'the delay is longer than a beat');

    return late;
}
