import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    at,
    distance,
    is_vector,
    normalize,
    subtract,
    VECTOR_UP,
    type Vector,
} from '@/philosophy/engine/vector';
import { rotate } from '../engine/basis';
import { INK_FIELDS } from '../engine/ink';
import { BEAT_LONG } from '../scenes/zero-copy/dance';
import { ZeroCopy } from '../scenes/zero-copy/scene';
import { create_library } from './fakes';
import { read_joint, read_tip } from './joints';
import { find_depth, find_nearest, list_points, load_skin, read_point, type Skin } from './skin';
import { play_run, read_cast, skip } from './stage';
import type { Cast } from '../engine/cast';
import type { Library } from '../engine/library';
import type { Picture } from '../engine/scene';
import address from '../scenes/zero-copy/pair.bin?url';
import layout from '../scenes/zero-copy/pair.json';

const ARM_PARTS = Object.freeze(['Arm', 'Finger', 'Hand', 'Twist'] as const);
const DANCERS = Object.freeze(['a_', 'b_'] as const);
const FINGERS = Object.freeze([0, 1, 2, 3, 4] as const);
const FRAME = 1 / 30;
const LONG = 60_000;
const RARE = 12;
const RIBBON_SPARSE = 4;
const SECONDS = 22;
const SETTLED = 4;
const SPARSE = 5;

interface Close {
    readonly bodies: number;
    readonly hands: readonly number[];
    readonly ribbon: number;
    readonly sunk: readonly number[];
    readonly view: number;
}

interface Dance {
    readonly closes: readonly Close[];
    readonly moments: readonly Moment[];
}

interface Moment {
    readonly feet: readonly Vector[];
    readonly hips: readonly number[];
    readonly wrists: number;
}

interface Parts {
    readonly back: readonly number[];
    readonly her: readonly number[];
    readonly her_hand: readonly number[];
    readonly him: readonly number[];
    readonly his_hand: readonly number[];
    readonly shoulder: readonly number[];
}

function is_body(bone: string, dancer: string): boolean {
    assert(bone.length > 0, 'the bone name is empty');
    assert(dancer.length > 0, 'the prefix of the dancer is empty');

    return bone.startsWith(dancer) && !ARM_PARTS.some((part) => bone.includes(part));
}

function list_joined(cast: Cast): readonly Vector[] {
    assert(cast.layout.rigs?.length === 2, 'the cast does not have 2 rigs');
    assert(FINGERS.length === 5, 'the list of fingers does not have 5 entries');

    return [
        read_joint(cast, 'a_', 'LeftHand'),
        read_joint(cast, 'b_', 'RightHand'),
        ...FINGERS.map((finger) => read_tip(cast, 'a_', 'Left', finger)),
        ...FINGERS.map((finger) => read_tip(cast, 'b_', 'Right', finger)),
    ];
}

function list_parts(skin: Skin): Parts {
    assert(skin.count > 0, 'the skin has no points');

    return {
        back: list_points(skin, (bone) => bone.startsWith('b_Spine')),
        her: list_points(skin, (bone) => is_body(bone, 'b_')),
        her_hand: list_points(skin, (bone) => bone.startsWith('b_LeftHand')),
        him: list_points(skin, (bone) => is_body(bone, 'a_')),
        his_hand: list_points(skin, (bone) => bone.startsWith('a_RightHand')),
        shoulder: list_points(skin, (bone) => (
            ['a_RightArm', 'a_RightShoulder', 'a_Spine2'].includes(bone)
        )),
    };
}

function list_ribbon({ inks }: Picture): readonly Vector[] {
    assert(inks.length > 0, 'the picture has no inks');

    const { painted } = at(inks, 0);
    const places: Vector[] = [];

    for (let first = 0; first < painted.length; first += INK_FIELDS * RIBBON_SPARSE) {
        const [x = 0, y = 0, z = 0] = [painted[first], painted[first + 1], painted[first + 2]];

        if ((painted[first + 11] ?? 0) > 0) places.push([x, y, z]);
    }

    return places;
}

function read_close(picture: Picture, skin: Skin, parts: Parts): Close {
    assert(picture.casts.length === 2, 'the picture does not have 2 casts');
    assert(skin.count > 0, 'the skin has no points');
    assert(parts.her.length > 0, 'the list of body points of the woman is empty');

    const cast = read_cast(picture, 1);
    const [x, , z] = rotate(cast.read('a_Hips').turned, [0, 0, 1]);
    const out = normalize([x, 0, z]);
    const back = read_points(cast, skin, parts.back);
    const her = read_points(cast, skin, parts.her);
    const her_hand = read_points(cast, skin, parts.her_hand);
    const him = read_points(cast, skin, parts.him);
    const his_hand = read_points(cast, skin, parts.his_hand);
    const shoulder = read_points(cast, skin, parts.shoulder);
    const near = [...him, ...her].filter((_, index) => index % SPARSE === 0);
    const ribbon = list_ribbon(picture);

    return {
        bodies: -find_depth(her, him, out),
        hands: [find_nearest(his_hand, back), find_nearest(her_hand, shoulder)],
        ribbon: find_nearest(ribbon, near),
        sunk: [find_depth(his_hand, back, out), find_depth(her_hand, shoulder, VECTOR_UP)],
        view: Math.min(...list_joined(cast).flatMap((hand) => (
            ribbon.map((place) => read_gap(picture.shot.eye, hand, place))
        ))),
    };
}

function read_gap(eye: Vector, near: Vector, behind: Vector): number {
    assert(is_vector(eye, near, behind), 'one of the 3 positions is not a valid vector');
    assert(distance(eye, near) > 0, 'the distance between the eye and the point is zero');

    const [one, other] = [normalize(subtract(near, eye)), normalize(subtract(behind, eye))];
    const gap = distance(one, other) * distance(eye, near);
    assert(gap >= 0, 'the gap is negative');

    return gap;
}

function read_moment(picture: Picture): Moment {
    assert(picture.casts.length === 2, 'the picture does not have 2 casts');
    assert(DANCERS.length === 2, 'the number of dancers is not 2');

    const cast = read_cast(picture, 1);

    return {
        feet: DANCERS.flatMap((dancer) => [
            read_joint(cast, dancer, 'LeftFoot'),
            read_joint(cast, dancer, 'RightFoot'),
        ]),
        hips: DANCERS.map((dancer) => read_joint(cast, dancer, 'Hips')[1]),
        wrists: distance(read_joint(cast, 'a_', 'LeftHand'), read_joint(cast, 'b_', 'RightHand')),
    };
}

function read_points(cast: Cast, skin: Skin, points: readonly number[]): readonly Vector[] {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(skin.count > 0, 'the skin has no points');
    assert(points.length > 0, 'the list of skin points is empty');

    return points.map((index) => read_point(cast, skin, index));
}

async function watch_dance(library: Library): Promise<Dance> {
    assert(library !== null, 'the library is null');

    const [scene, skin] = await Promise.all([ZeroCopy.load(library), load_skin(layout, address)]);
    const parts = list_parts(skin);
    const [closes, moments]: [Close[], Moment[]] = [[], []];
    const started = play_run(scene, { frame: FRAME, seconds: 5, started: 0, step: 0 }, skip);

    play_run(scene, { frame: FRAME, seconds: SECONDS, started, step: 2 }, (picture) => {
        if (moments.length % RARE === 0) closes.push(read_close(picture, skin, parts));

        moments.push(read_moment(picture));
    });

    return { closes, moments };
}

const library = create_library();
const { closes, moments } = await watch_dance(library);

afterAll(() => { mock.restore(); });

describe('a couple on the dance floor', () => {
    test('the bodies do not intersect and are less than 1.6 apart', () => {
        expect(Math.min(...closes.map(({ bodies }) => bodies))).toBeGreaterThan(0);
        expect(Math.max(...closes.map(({ bodies }) => bodies))).toBeLessThan(1.6);
    });

    test('one hand rests on the back and one on the shoulder of the partner', () => {
        expect(Math.max(...closes.flatMap(({ hands }) => hands))).toBeLessThan(0.2);
        expect(Math.max(...closes.flatMap(({ sunk }) => sunk))).toBeLessThan(0.15);
    });

    test('the wrists of the joined hands are 0.9 to 1.1 apart', () => {
        const apart = moments.map(({ wrists }) => wrists);

        expect(Math.min(...apart)).toBeGreaterThan(0.9);
        expect(Math.max(...apart)).toBeLessThan(1.1);
    });

    test('the hips are higher than 8.7 in each frame', () => {
        expect(Math.min(...moments.flatMap(({ hips }) => hips))).toBeGreaterThan(8.7);
    });

    test.each([
        ['the man', 0],
        ['the woman', 2],
    ] as const)('at least one foot of %s is still', (_, first) => {
        for (let index = 1; index < moments.length; index += 1) {
            const [before, now] = [at(moments, index - 1), at(moments, index)];
            const slid = [first, first + 1].map((foot) => (
                distance(at(before.feet, foot), at(now.feet, foot))
            ));

            expect(Math.min(...slid)).toBeLessThan(1e-3);
        }
    });

    test('the feet land within 2 frames of a beat', () => {
        const late: number[] = [];

        for (let index = SETTLED / FRAME; index < moments.length; index += 1) {
            const [past, before, now] = [2, 1, 0].map((ago) => at(moments, index - ago).feet);
            const time = index * FRAME;

            for (const foot of [0, 1, 2, 3]) {
                const spots = [past, before, now].map((feet) => at(feet ?? [], foot));
                const [moved, moves] = [0, 1].map((spot) => (
                    distance(at(spots, spot), at(spots, spot + 1)) > 1e-3
                ));

                if (!moved) continue;
                if (moves) continue;

                late.push(Math.abs(time - Math.round(time / BEAT_LONG) * BEAT_LONG));
            }
        }

        expect(late.length).toBeGreaterThan(40);
        expect(Math.max(...late)).toBeLessThan(2 * FRAME);
    });

    test('the ribbon of sound is more than 0.6 away from the bodies', () => {
        expect(Math.min(...closes.map(({ ribbon }) => ribbon))).toBeGreaterThan(0.6);
    });

    test('the ribbon of sound is not visible behind the joined hands', () => {
        expect(Math.min(...closes.map(({ view }) => view))).toBeGreaterThan(1.2);
    });
});

describe('a couple at the back of the room', () => {
    test.each([9, 10.2, 11.4, 12.6])('stands upright after %d seconds', async (wait) => {
        const scene = await ZeroCopy.load(library);
        const hips: number[] = [];
        const strides: number[] = [];
        const started = play_run(scene, { frame: 0.1, seconds: wait, started: 0, step: 0 }, skip);

        play_run(scene, { frame: FRAME, seconds: 3, started, step: 1 }, (picture) => {
            const moment = read_moment(picture);
            hips.push(...moment.hips);

            for (const first of [0, 2]) {
                strides.push(distance(at(moment.feet, first), at(moment.feet, first + 1)));
            }
        });

        expect(Math.min(...hips)).toBeGreaterThan(8.7);
        expect(Math.max(...strides)).toBeLessThan(4);
    }, LONG);
});
