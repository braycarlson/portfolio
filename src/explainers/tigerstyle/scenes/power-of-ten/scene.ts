import { ease, mix, smooth } from '@/explainers/engine/easing';
import { at, normalize, scale, VECTOR_ZERO, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BASIS_STILL, tilt } from '../../engine/basis';
import { Camera, type CameraPlan } from '../../engine/camera';
import { Figure, type Arm, type Held, type Side } from '../../engine/figure';
import { create_look, read_hex, read_tones } from '../../engine/look';
import { FINGERS, HAND, KEYS, PIECES, read_finger, read_hand, type Finger } from './playing';
import type { Cast } from '../../engine/cast';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import type { Now, Picture, Scene } from '../../engine/scene';
import type { Shot } from '../../engine/view';
import address from './cast.bin?url';
import layout from './cast.json';

const DIP = 0.075;
const EMBER = read_hex('ff8f6e');
const HANDS_APART = 2.1;
const HANDS_TURN = 0.12;
const HOVER = 0.07;
const HUSH_RATE = 9;
const KEY_FAR = 4.24;
const KEY_NEAR = 2.80;
const KEY_STEP = 0.235;
const KEY_TOP = 0.30;
const NOTES = Object.freeze([4, 5, 6, 7, 2, 4, 5, 6, 7, 2] as const);
const SEAT: Vector = Object.freeze([0, -1.75, -2.15] as const);
const STILLS = Object.freeze([10.6, 7, 6.4]);

const LOOK = create_look({
    floor_edge: [4.34, 10000],
    haze_deep: read_hex('3d1408'),
    haze_middle: read_hex('cf6a2c'),
    haze_pale: read_hex('ffe9c4'),
    lamp: [3.4, -1.6, -15],
    lamp_goal: [-2, 5.5, 12],
    shade_angle: 74,
    shade_goal: [0, 1.5, 0],
    smoke_back: read_hex('ffe9d6', 1.5),
    tones: read_tones([
        '21c3b6',
        'fff0d4',
        'c4f1ff',
        'ff8438',
        'ffd23f',
        'ff5d8f',
        '7cf2c4',
        'b69cff',
    ]),
});

const NARROW: Shot = Object.freeze({
    angle: 21.4,
    eye: [-6, 21, 43],
    goal: [0.55, 0.2, 2.6],
    shift: [0, 0.28],
} as const);

const PLAN: CameraPlan = Object.freeze({
    close: { angle: 6.2, eye: [-8, 20, 43], goal: [0.1, 0.8, 2.6], shift: [0.30, 0] },
    narrow: [
        NARROW,
        { ...NARROW, goal: [0.3, 0.2, 2.6] },
        { ...NARROW, goal: [0.75, 0.2, 2.6] },
    ],
    opening: [0.6, 5.2],
    shots: [
        { angle: 14.2, eye: [-6, 21, 43], goal: [0.35, 0.3, 2.4], shift: [0.30, 0] },
        { angle: 13.4, eye: [-3, 18, 45], goal: [0.2, 0.35, 2.4], shift: [0.30, 0] },
        { angle: 14.4, eye: [-9, 20, 43], goal: [0.35, 0.4, 2.4], shift: [0.30, 0] },
    ],
    sway: 1,
} as const);

export class PowerOfTen implements Scene {
    public readonly stills = STILLS;
    private readonly camera = new Camera(PLAN);
    private readonly cast: Cast;
    private readonly ink: Ink;
    private readonly player: Figure;
    private clock = 0;
    private counted = 1;
    private digits: readonly Finger[] = [];
    private ease = 0;
    private heard: readonly Finger[] = [];
    private step = 0;
    private world = 0;

    private constructor(cast: Cast, ink: Ink) {
        assert(cast.layout.rigs !== undefined, 'there is nobody at the piano');
        assert(ink !== null, 'the strings have no colour');

        this.cast = cast;
        this.ink = ink;
        this.player = new Figure(cast);
    }

    public static async load(library: Library): Promise<PowerOfTen> {
        assert(library !== null, 'a scene takes its props from the library');

        const cast = await library.load(layout, address);
        const groups = Array.from({ length: FINGERS }, (_, finger) => `string_${finger}`);
        const size = { points: 24, strokes: FINGERS * 2 };

        return new PowerOfTen(cast, library.ink('power-of-ten', size, ['keys', ...groups]));
    }

    public play(now: Now): Picture {
        assert(now.spent >= 0, 'time ran backwards');
        assert(now.step < STILLS.length, 'the scene has no such step');

        if (now.step !== this.step) {
            this.step = now.step;
            this.clock = 0;
        }

        this.world += now.spent;
        this.clock += now.started > 2.4 ? now.spent : 0;
        this.ease = ease(this.ease, now.step === 1 ? 0 : 1, 2.2, now.spent);

        const piece = at(PIECES, this.step);
        const fingers = Array.from({ length: FINGERS }, (_, finger) => (
            read_finger(piece, finger, this.clock)
        ));
        this.listen(fingers, now.spent);
        this.pose(fingers);
        this.paint();
        this.show(now);

        const ember = this.cast.read_drawn('ember');

        return {
            casts: [this.cast],
            clock: this.clock,
            front: 1,
            glows: [{ halo: 0.05, place: ember, size: 0.09, tint: scale(EMBER, 0.5) }],
            haze: smooth(0.2, 3.2, now.started),
            inks: [this.ink],
            look: LOOK,
            passed: now.spent,
            shot: this.camera.advance(now),
            smokes: [{ breath: 1, from: ember, push: VECTOR_ZERO, size: 0.6 }],
            time: this.world,
        };
    }

    private listen(fingers: readonly Finger[], spent: number): void {
        assert(fingers.length === FINGERS, 'the player has ten fingers');
        assert(spent >= 0, 'time ran backwards');

        const left = Math.exp(-spent * HUSH_RATE);
        this.heard = fingers.map((finger, index) => {
            const { ring, rung, struck } = this.heard[index] ?? finger;

            return ring * left > finger.ring
                ? { ...finger, ring: ring * left, rung, struck: struck + spent }
                : finger;
        });
    }

    private paint(): void {
        const { heard, ink } = this;
        assert(heard.length === FINGERS, 'the player has ten fingers');

        ink.clear();
        ink.level('keys', { even: 1 });

        for (const [index, { down, ring, rung, struck }] of heard.entries()) {
            const x = read_key(rung);
            const tone = at(NOTES, index);
            const string = `string_${index}`;
            ink.level(string, {
                even: 1,
                grown: smooth(0, 0.22, struck),
                light: ring * 1.25,
                swing: ring * 0.55 * smooth(0, 0.1, struck),
            });

            if (ring < 0.02) continue;

            ink.lay({
                facing: normalize([0, 1, 0.12]),
                group: 0,
                seed: 0.11 + index * 0.07,
                tone,
                width: 0.196 * smooth(0, 0.3, ring),
            }, (share) => [
                x,
                KEY_TOP + 0.012 - DIP * down * share,
                mix(KEY_FAR, KEY_NEAR, share),
            ]);

            const end = this.read_end(rung) - 0.42 * this.counted;

            ink.lay({
                facing: normalize([0, 1, 0.5]),
                group: index + 1,
                seed: 0.2 + index * 0.09,
                tone,
                width: 0.085,
            }, (share) => [x * (1 - 0.03 * share), 0.14, mix(4.5, end, share)]);
        }
    }

    private pose(fingers: readonly Finger[]): void {
        assert(fingers.length === FINGERS, 'the player has ten fingers');

        const { player, world } = this;
        const beat = Math.sin(world * Math.PI * 2);
        const slow = Math.sin(world * Math.PI * 0.5);
        const loose = this.ease;
        const piece = at(PIECES, this.step);
        const rock = (slow * 2.6 + beat * 0.7) * loose;
        const looks = (read_hand(piece, 0, this.clock) - 13) * -1.2;
        const leg = { ankle: [0, -6, 2] as const, pole: [0, 0, 1] as const, toes: 0, yaw: 0 };

        player.pose({
            arms: { Left: this.reach('Left', fingers), Right: this.reach('Right', fingers) },
            chest: [
                tilt(7, 0, rock * 0.4),
                tilt(9, rock * 0.6, rock * 0.5),
                tilt(9, 0, rock * 0.4),
            ],
            head: [
                tilt(8),
                tilt(8 + beat * 1.2 * loose),
                tilt(10 + beat * loose, looks, -rock),
            ],
            hips: BASIS_STILL,
            legs: { Left: leg, Right: leg },
            place: SEAT,
            shoulders: { Left: BASIS_STILL, Right: BASIS_STILL },
        });
    }

    private reach(side: Side, fingers: readonly Finger[]): Arm {
        assert(side.length > 0, 'a hand is left or right');
        assert(fingers.length === FINGERS, 'the player has ten fingers');

        const hand = side === 'Left' ? 1 : -1;
        const first = side === 'Left' ? HAND : 0;
        const mine = fingers.slice(first, first + HAND);
        const middle = at(mine, 2);
        const across = read_key(middle.key) + hand * 0.02;
        const turned = (across - hand * HANDS_APART) * HANDS_TURN - hand * 0.05;
        const down = mine.reduce((sum, finger) => sum + finger.down, 0) / HAND;
        const bounce = 0.05 * (1 - down) * this.ease;
        const held: Held = {
            curls: [],
            palm: normalize([hand * -0.10, -1, 0.10]),
            place: [across, KEY_TOP + 0.62 + bounce, 2.80],
            spread: 0,
            thumb: [16, -6],
            way: normalize([turned, -0.02 - bounce, 1]),
        };
        const { lift } = at(PIECES, this.step);

        const curls = Array.from({ length: HAND }, (_, finger) => {
            const place = side === 'Left' ? finger : HAND - 1 - finger;
            const { down: dip, key, raised } = at(mine, place);
            const over = HOVER * (1 - dip) + lift * raised - DIP * 0.8 * dip;
            const deep = finger === 0 ? 2.76 : 3.44 - Math.abs(finger - 2) * 0.05;

            return this.player.touch(side, held, {
                bent: finger === 0 ? [12, 18] : [44, 26],
                finger,
                goal: [read_key(key), KEY_TOP + over, deep],
                pad: 0.06,
            });
        });

        return { ...held, curls, pole: [hand * 0.3, -1, -0.3] };
    }

    private read_end(key: number): number {
        assert(key >= 0, 'the keys are counted from zero');

        const [, end = 5] = at(layout.strings, Math.round(key));
        assert(end > 0, 'a string ends in front of the keys');

        return end;
    }

    private show({ spent, started }: Now): void {
        assert(spent >= 0, 'time ran backwards');
        assert(started >= 0, 'the scene never opened');

        const grown = smooth(0.3, 3.4, started);
        this.cast.level('keys', { even: 1, grown: smooth(0.1, 2.0, started) });
        this.cast.level('sharps', { even: 1, grown: smooth(0.4, 2.2, started) });
        this.cast.level('strings', { even: 1, grown: smooth(0.8, 2.8, started), light: 0.42 });
        this.cast.level('case', { grown: smooth(1.0, 3.2, started) });
        this.cast.level('player', { grown });
        const counted = ease(this.counted, this.step === 0 ? 1 : 0, 4, spent);
        this.counted = counted;

        if (this.step === 0) this.digits = this.heard;

        for (const [index, { ring, struck }] of this.digits.entries()) {
            this.cast.level(`digit_${index}`, {
                cover: counted * smooth(0, 0.3, ring),
                grown: ring > 0.02 ? smooth(0.05, 0.4, struck) : 0,
            });
        }

        this.cast.level('title', { grown: smooth(1.8, 4.6, started) });
    }
}

function read_key(key: number): number {
    assert(Number.isFinite(key), 'a key has a place');

    const x = (key - (KEYS - 1) / 2) * KEY_STEP;
    assert(Number.isFinite(x), 'the key is out of range');

    return x;
}

