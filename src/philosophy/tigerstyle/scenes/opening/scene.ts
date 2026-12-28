import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { add, scale, subtract, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL } from '../../engine/basis';
import { Camera, is_slim, type CameraPlan } from '../../engine/camera';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { FLAME_STROKES, paint_flame, paint_sparks } from './flame';
import { LEAVE, LIT, OUT, Smoker, STRIKE } from './smoker';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Glow, Now, Picture, Scene } from '../../engine/scene';
import type { Source } from '../../engine/ribbon';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

export const LAMP = OUT + 0.35;
export const LOOP = 9;

const EMBER = read_hex('ff7a3c');
const FLAME = read_hex('ffae5c');

const GROUPS = Object.freeze([
    'band',
    'cigarette',
    'face',
    'glint',
    'hands',
    'hat',
    'shirt',
    'suit',
    'under',
]);

const STILLS = Object.freeze([9]);
const TITLE: Vector = Object.freeze([-27.7, 76.6, -6] as const);
const TITLE_NARROW: Vector = Object.freeze([-6.4, 93.8, -14] as const);

const LOOK = create_look({
    floor: 0,
    haze_deep: read_hex('150a2c'),
    haze_middle: read_hex('8c3f8e'),
    haze_pale: read_hex('ffc9a0'),
    lamp: [13, 82, -26],
    lamp_goal: [4, 78, 12],
    mist_least: 0.09,
    shade_angle: 78,
    shade_goal: [6, 78, 0],
    smoke_back: read_hex('ffd9c4', 1.5),
    tones: read_tones([
        'ffe9cf',
        'ffb488',
        'ff9a3c',
        'a04aa8',
        'b48cff',
        'ff7f8a',
        'ff5a4a',
        'ffcf5a',
    ]),
});

const CLOSE: Shot = Object.freeze({
    angle: 21,
    eye: [0, 76, 56],
    goal: [6.2, 74.6, 0],
    shift: [0, 0],
} as const);

const WIDE: Shot = Object.freeze({
    angle: 30,
    eye: [0, 76, 56],
    goal: [-0.8, 75.4, 0],
    shift: [0, 0],
} as const);

const NARROW: Shot = Object.freeze({
    angle: 44,
    eye: [0, 76, 56],
    goal: [10.4, 80.9, 0],
    shift: [0, 0],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: CLOSE,
    narrow: [NARROW],
    opening: [LEAVE - 0.1, LEAVE + 1.8],
    shots: [WIDE],
    sway: 0.6,
} as const);

export class Opening implements Scene {
    public readonly peak = { fixed: 0.31, pixels: 0.85 };
    public readonly start = { fixed: 0.12, pixels: 0.62 };
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly ink: Ink;
    private readonly smoker: Smoker;
    private world = 0;

    private constructor(cast: Cast, ink: Ink) {
        assert(cast.layout.rigs !== undefined, 'there is nobody to light a match');
        assert(ink !== null, 'the match does not burn');

        this.cast = cast;
        this.ink = ink;
        this.smoker = new Smoker(cast);
    }

    public static async load(library: Library): Promise<Opening> {
        assert(library !== null, 'a scene takes its props from the library');

        const cast = await library.load(layout, address);
        const size = { points: 16, strokes: FLAME_STROKES };
        const ink = library.ink('flame', size, ['flame', 'spark']);

        return new Opening(cast, ink);
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'time ran backwards');
        assert(now.step < STILLS.length, 'the scene has no such step');

        const { cast } = this;
        const { spent, started } = now;
        this.world += spent;
        cast.put(VECTOR_ZERO, 0);
        cast.dye(LOOK.tones);
        this.smoker.pose(started, this.world);

        const lamp = smooth(LAMP, LAMP + 1.6, started);
        const flame = this.burn(started);
        const drawn = read_drawn(started);
        const ember = cast.read_spot('ember');
        this.light(started, lamp);
        cast.move('title', BASIS_STILL, is_slim(now.aspect) ? TITLE_NARROW : TITLE);

        return {
            casts: [cast],
            clock: now.since,
            flame: {
                place: flame.high > 0.05 ? flame.place : add(ember, [-0.6, 0, 0.4]),
                power: flame.power + 0.35 * drawn,
            },
            front: mix(0.15, 1, lamp),
            glows: this.read_glows(flame, started, drawn),
            haze: lamp,
            inks: [this.ink],
            look: LOOK,
            passed: spent,
            shot: this.camera.advance(now),
            smokes: this.read_smokes(started, drawn),
            time: this.world,
        };
    }

    private burn(started: number): { high: number; place: Vector; power: number } {
        assert(started >= 0, 'the night has not begun');

        const { cast, ink, world } = this;
        const base = cast.read_spot('flame');
        const flared = smooth(STRIKE, STRIKE + 0.10, started);
        const calm = smooth(STRIKE + 0.15, STRIKE + 0.7, started);
        const alive = 1 - smooth(OUT - 0.18, OUT, started);
        const drawn = read_pulls(started);
        const high = flared * alive * mix(3.3, 2.1, calm) * (1 - 0.35 * drawn);
        const flicker = 1 + 0.07 * Math.sin(world * 11.7) + 0.05 * Math.sin(world * 23.1);
        const shaken = smooth(LEAVE + 0.05, LEAVE + 0.2, started);
        const lean = add(
            scale(subtract(cast.read_spot('ember'), add(base, [0, high, 0])), drawn * 0.7),
            [Math.sin((started - LEAVE) * 42 + 2.2) * shaken * 1.4, 0, 0],
        );
        ink.clear();
        ink.level('flame', { even: 1, light: 1.35 });
        ink.level('spark', { even: 1, light: 1.8 });
        paint_flame(ink, { base, high: high * flicker, lean, time: world });
        paint_sparks(ink, base, started - STRIKE + 0.06);

        return {
            high,
            place: add(base, [lean[0] * 0.4, high * 0.45, 0.2]),
            power: flared * alive * mix(4.6, 2.5, calm) * flicker * (1 - 0.2 * drawn),
        };
    }

    private light(started: number, lamp: number): void {
        assert(started >= 0, 'the night has not begun');
        assert(lamp >= 0, 'the lamp is never darker than off');

        const { cast } = this;

        for (const group of GROUPS) cast.level(group, { grown: 1, light: lamp });

        cast.level('match', { grown: 1, light: 0 });
        cast.level('tiger', { grown: smooth(LAMP + 0.8, LAMP + 2.2, started), light: 1 });
        cast.level('style', { grown: smooth(LAMP + 1.3, LAMP + 2.8, started), light: 1 });
    }

    private read_glows(
        flame: { readonly high: number; readonly place: Vector; readonly power: number },
        started: number,
        drawn: number,
    ): readonly Glow[] {
        assert(flame.power >= 0, 'a flame is never darker than out');
        assert(started >= 0, 'the night has not begun');
        assert(drawn >= 0, 'nobody breathes less than nothing');

        const lit = smooth(LIT + 0.25, LIT + 0.6, started);

        return [
            {
                halo: 0.42,
                place: flame.place,
                size: 2.6,
                tint: scale(FLAME, 0.22 * flame.power),
            },
            {
                halo: 0.10,
                place: this.cast.read_spot('ember'),
                size: 0.5,
                tint: scale(EMBER, lit * mix(0.45, 1.5, drawn)),
            },
        ];
    }

    private read_smokes(started: number, drawn: number): readonly Source[] {
        assert(started >= 0, 'the night has not begun');
        assert(drawn >= 0, 'nobody breathes less than nothing');

        const { cast } = this;
        const lit = smooth(LIT + 0.4, LIT + 0.9, started);
        const late = started - LAMP;
        const turn = late > 0 ? late % LOOP : LOOP;
        const breath = smooth(0.05, 0.4, turn) * (1 - smooth(1.5, 2.3, turn));

        return [
            { breath: lit * 0.9, from: cast.read_spot('ember'), push: VECTOR_ZERO, size: 2 },
            {
                breath,
                from: cast.read_spot('mouth'),
                push: read_blow(turn),
                size: 2.8,
            },
        ];
    }
}

function read_blow(late: number): Vector {
    assert(late >= 0, 'a breath is let out after it is taken');

    return [
        -8.4 + late * 1.6 + 1.5 * Math.sin(late * 13),
        0.5 + 1.9 * Math.sin(late * 9.1 + 0.6) + 0.6 * Math.sin(late * 21),
        0.6 + 1.5 * Math.sin(late * 7.3 + 2),
    ];
}

function read_drawn(started: number): number {
    assert(started >= 0, 'the night has not begun');

    const late = started - LAMP + 1.9;
    const turn = late > LOOP ? late % LOOP : 0;
    const again = turn > 0 ? smooth(0, 0.35, turn) * (1 - smooth(1.0, 1.5, turn)) : 0;
    const drawn = Math.max(read_pulls(started), again);
    assert(drawn <= 1, 'nobody breathes more than their fill');

    return drawn;
}

function read_pulls(started: number): number {
    assert(started >= 0, 'the night has not begun');

    const [first, second] = [LIT + 0.10, LIT + 0.66].map((from) => (
        smooth(from, from + 0.18, started) * (1 - smooth(from + 0.34, from + 0.54, started))
    ));
    const pulled = Math.max(first ?? 0, second ?? 0);
    assert(pulled <= 1, 'nobody breathes more than their fill');

    return pulled;
}
