import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { mix, mix_vector } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import {
    at,
    distance,
    dot,
    is_vector,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { INK_FIELDS } from '../engine/ink';
import { create_view } from '../engine/view';
import { load_program } from '../scenes/programs';
import { ZeroCopy } from '../scenes/zero-copy/scene';
import { BACK, FRONT, Travel, type Floor } from '../scenes/zero-copy/travel';
import { create_library } from './fakes';
import { find_rig, read_joint } from './joints';
import { find_nearest, list_points, load_skin, read_point, type Skin } from './skin';
import { read_cast } from './stage';
import type { Cast } from '../engine/cast';
import type { Picture } from '../engine/scene';
import deck_address from '../scenes/zero-copy/deck.bin?url';
import deck_layout from '../scenes/zero-copy/deck.json';
import pair_address from '../scenes/zero-copy/pair.bin?url';
import pair_layout from '../scenes/zero-copy/pair.json';

const AHEAD = 0.9;
const DANCERS = Object.freeze(['a_', 'b_'] as const);
const EVENINGS = Object.freeze([71, 72, 73]);
const FRAME = 1 / 20;
const HD = 16 / 9;
const LONG = 60_000;
const MACHINES = Object.freeze(['second', 'third'] as const);
const PARTS = Object.freeze(['Foot', 'Hand', 'Head', 'Leg', 'ToeBase', 'Twist'] as const);
const PHONE = 390 / 844;
const QUIET = 20;
const RADIANS = Math.PI / 180;
const RARE = 3;
const SCREENS = Object.freeze([['window', HD], ['phone', PHONE]] as const);
const SPARSE = 5;
const TOUR = Object.freeze([{ seconds: 9, step: 1 }, { seconds: 18, step: 2 }]);
const TRIPS = Object.freeze(Array.from({ length: 20 }, (_, index) => 500 + index));

type Watch = (picture: Picture, visit: Visit) => void;

interface Moment {
    readonly couples: number;
    readonly feet: readonly Vector[];
    readonly hands: number;
    readonly hips: readonly Vector[];
    readonly machines: readonly number[];
}

interface Visit {
    readonly seconds: number;
    readonly step: number;
}

function create_visits(seed: number, seconds: number): readonly Visit[] {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(seconds > 0, 'the number of seconds is not positive');

    const random = create_random(seed);
    const visits: Visit[] = [{ seconds: mix(0.5, 5, random()), step: 0 }];

    for (let left = seconds; left > 0; left -= at(visits, visits.length - 1).seconds) {
        const { step } = at(visits, visits.length - 1);
        const long = mix(0.3, 14, random() ** 2);
        visits.push({ seconds: long, step: (step + 1 + Math.floor(random() * 2)) % 3 });
    }

    return visits;
}

function list_corners(skin: Skin, machine: string): readonly number[] {
    assert(skin.count > 0, 'the skin has no points');
    assert(machine.length > 0, 'the machine name is empty');

    const points = list_points(skin, (bone) => bone === machine);

    return [0, 2].flatMap((axis) => {
        const sorted = points.toSorted((one, other) => (
            (skin.places[one * 3 + axis] ?? 0) - (skin.places[other * 3 + axis] ?? 0)
        ));

        return [at(sorted, 0), at(sorted, sorted.length - 1)];
    });
}

function list_joints(cast: Cast): readonly Vector[] {
    assert(cast.layout.rigs?.length === 2, 'the cast does not have 2 rigs');
    assert(PARTS.length > 0, 'the list of parts is empty');

    return DANCERS.flatMap((dancer) => (
        find_rig(cast, dancer).names
            .filter((name) => PARTS.some((part) => name.endsWith(part)))
            .map((name) => read_joint(cast, dancer, name))
    ));
}

function list_ribbon({ inks }: Picture): readonly Vector[] {
    assert(inks.length > 0, 'the list of inks is empty');

    const { painted } = at(inks, 0);
    const places: Vector[] = [];

    for (let first = 0; first < painted.length; first += INK_FIELDS * SPARSE) {
        const [x = 0, y = 0, z = 0] = [painted[first], painted[first + 1], painted[first + 2]];

        if ((painted[first + 11] ?? 0) > 0) places.push([x, y, z]);
    }

    return places;
}

function play(scene: ZeroCopy, visits: readonly Visit[], aspect: number, watch: Watch): void {
    assert(scene !== null, 'the scene is null');
    assert(visits.length > 0, 'the list of visits is empty');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(typeof watch === 'function', 'the watch callback is not a function');

    let started = 0;

    for (const visit of visits) {
        const { step } = visit;

        for (let since = FRAME; since <= visit.seconds; since += FRAME) {
            started += FRAME;
            const now = { aspect, lean: [0, 0], since, spent: FRAME, started, step } as const;
            watch(scene.play(now), visit);
        }
    }
}

function read_aside({ shot }: Picture, aspect: number, place: Vector): number {
    assert(shot.angle > 0, 'the view angle is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(is_vector(place), 'the position is not a valid vector');

    const { ahead, eye, lens, right } = create_view(shot, aspect);
    const away = subtract(place, eye);

    const aside = Math.abs(dot(right, away) / dot(ahead, away) / lens[0] + shot.shift[0]);
    assert(aside >= 0, 'the horizontal offset is negative');

    return aside;
}

function read_moment(picture: Picture, corners: readonly (readonly number[])[]): Moment {
    assert(picture.casts.length === 2, 'the picture does not have 2 casts');
    assert(corners.length === MACHINES.length, 'the numbers of corner lists and machines differ');

    const [player, couple] = [read_cast(picture, 0), read_cast(picture, 1)];
    const joints = list_joints(couple);

    return {
        couples: picture.casts.filter(({ layout }) => layout.rigs?.length === 2).length,
        feet: DANCERS.flatMap((dancer) => [
            read_joint(couple, dancer, 'LeftFoot'),
            read_joint(couple, dancer, 'RightFoot'),
        ]),
        hands: distance(
            read_joint(couple, 'a_', 'LeftHand'),
            read_joint(couple, 'b_', 'RightHand'),
        ),
        hips: DANCERS.map((dancer) => read_joint(couple, dancer, 'Hips')),
        machines: corners.map((points) => (
            read_room(joints, points.map((point) => read_point(player, deck, point)))
        )),
    };
}

function read_place(picture: Picture): Vector {
    assert(picture.casts.length === 2, 'the picture does not have 2 casts');
    assert(DANCERS.length === 2, 'the number of dancers is not 2');

    const [he, she] = DANCERS.map((dancer) => read_joint(read_cast(picture, 1), dancer, 'Hips'));
    const [x, , z] = mix_vector(he ?? BACK, she ?? BACK, 0.5);

    return [x, 0, z];
}

function read_room(ones: readonly Vector[], others: readonly Vector[]): number {
    assert(ones.length > 0, 'the first list of positions is empty');
    assert(others.length > 0, 'the second list of positions is empty');

    return Math.max(...[0, 2].map((axis) => {
        const [one, other] = [ones, others].map((places) => places.map((place) => at(place, axis)));
        assert(one !== undefined, 'the first list of coordinates is missing');
        assert(other !== undefined, 'the second list of coordinates is missing');

        return Math.max(
            Math.min(...one) - Math.max(...other),
            Math.min(...other) - Math.max(...one),
        );
    }));
}

function travel(seed: number, watch: (before: Floor, now: Floor) => void): void {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(typeof watch === 'function', 'the watch callback is not a function');

    const way = new Travel();
    let before = way.read();

    for (const { seconds, step } of create_visits(seed, 90)) {
        for (let since = 0; since < seconds; since += FRAME) {
            way.advance(FRAME, step === 2);
            const now = way.read();
            watch(before, now);
            before = now;
        }
    }
}

const library = create_library();
const [deck, pair] = await Promise.all([
    load_skin(deck_layout, deck_address),
    load_skin(pair_layout, pair_address),
]);

const corners = MACHINES.map((name) => list_corners(deck, name));
const evenings = await Promise.all(EVENINGS.map(async (seed) => {
    const moments: Moment[] = [];
    play(await ZeroCopy.load(library), create_visits(seed, 30), HD, (picture) => {
        moments.push(read_moment(picture, corners));
    });

    return moments;
}));

afterAll(() => { mock.restore(); });

describe('Travel', () => {
    test.each(TRIPS)('moves and turns at a limited speed (seed %d)', (seed) => {
        travel(seed, (before, now) => {
            expect(distance(before.place, now.place) / FRAME).toBeLessThan(10);
            expect(Math.abs(now.heading - before.heading) / FRAME).toBeLessThan(90);
        });
    });

    test.each(TRIPS)('the heading is parallel to the path within 30 degrees (seed %d)', (seed) => {
        travel(seed, (before, now) => {
            const [x, , z] = subtract(now.place, before.place);

            if (Math.hypot(x, z) / FRAME < 3) return;

            const aside = Math.sin(now.heading * RADIANS - Math.atan2(x, z));

            expect(Math.abs(aside)).toBeLessThan(0.5);
        });
    });

    test.each(TRIPS)('read(0.9) predicts the position after 0.9 seconds (seed %d)', (seed) => {
        const way = new Travel();

        for (const { seconds, step } of create_visits(seed, 40)) {
            for (let since = 0; since < seconds; since += FRAME) way.advance(FRAME, step === 2);

            const told = way.read(AHEAD);

            for (let since = 0; since < AHEAD - FRAME / 2; since += FRAME) {
                way.advance(FRAME, step === 2);
            }

            expect(distance(told.place, way.read().place)).toBeLessThan(0.2);
        }
    });

    test('reaches the front and returns to the back', () => {
        const way = new Travel();

        for (const [comes, goal] of [[true, FRONT], [false, BACK], [true, FRONT]] as const) {
            for (let since = 0; since < 22; since += FRAME) way.advance(FRAME, comes);

            expect(distance(way.read().place, goal)).toBeLessThan(0.5);
        }
    });
});

describe.each(EVENINGS)('a couple that crosses the room (seed %d)', (seed) => {
    const moments = at(evenings, EVENINGS.indexOf(seed));

    test('the picture contains one couple in all steps', () => {
        expect(new Set(moments.map(({ couples }) => couples))).toEqual(new Set([1]));
    });

    test('stands upright with joined hands', () => {
        const hands = moments.map((moment) => moment.hands);
        const hips = moments.flatMap((moment) => moment.hips.map(([, high]) => high));

        expect(Math.min(...hips)).toBeGreaterThan(8.7);
        expect(Math.min(...hands)).toBeGreaterThan(0.9);
        expect(Math.max(...hands)).toBeLessThan(1.1);
    });

    test('does not touch the machines', () => {
        expect(Math.min(...moments.flatMap(({ machines }) => machines))).toBeGreaterThan(1);
    });

    test('each dancer has at least one foot at rest and the hips move without jumps', () => {
        for (let index = 1; index < moments.length; index += 1) {
            const [before, now] = [at(moments, index - 1), at(moments, index)];
            const slid = now.feet.map((place, foot) => distance(place, at(before.feet, foot)));

            expect(Math.min(...slid.slice(0, 2))).toBeLessThan(1e-3);
            expect(Math.min(...slid.slice(2))).toBeLessThan(1e-3);
            expect(distance(at(before.hips, 0), at(now.hips, 0)) / FRAME).toBeLessThan(12);
        }
    });

    test('does not stand still for a second', () => {
        for (let index = QUIET; index < moments.length; index += 1) {
            const seen = moments.slice(index - QUIET, index + 1).map(({ hips }) => at(hips, 0));
            const last = at(seen, QUIET);

            expect(Math.max(...seen.map((place) => distance(place, last)))).toBeGreaterThan(0.05);
        }
    });
});

describe('a couple in the picture', () => {
    test.each(SCREENS)('remains inside the picture (%s)', async (_, aspect) => {
        const aside: number[] = [];
        play(await ZeroCopy.load(library), TOUR, aspect, (picture, { step }) => {
            if (step !== 2) return;

            aside.push(...list_joints(read_cast(picture, 1)).map((joint) => (
                read_aside(picture, aspect, joint)
            )));
        });

        expect(Math.max(...aside)).toBeLessThan(1);
    }, LONG);

    test('is at its destination at the time of the still picture', async () => {
        const scene = await ZeroCopy.load(library);
        const visits = [2, 1, 2].map((step) => ({ seconds: at(scene.stills, step), step }));
        const places = new Map<Visit, Vector>();
        play(scene, visits, HD, (picture, visit) => places.set(visit, read_place(picture)));

        for (const visit of visits) {
            const place = places.get(visit);
            assert(place !== undefined, 'the visit has no position');

            expect(distance(place, visit.step === 2 ? FRONT : BACK)).toBeLessThan(1.5);
        }
    }, LONG);

    test('the footsteps are heard from the departure to the arrival', async () => {
        const { sheet } = await load_program('zero-copy');
        const steps = at(sheet, 2).find(({ name }) => name === 'step');
        assert(steps !== undefined, 'the cue of the footsteps is missing');
        assert(steps.rise !== null, 'the cue of the footsteps has no rise');

        const places: Vector[] = [];
        play(await ZeroCopy.load(library), TOUR, HD, (picture, { step }) => {
            if (step === 2) places.push(read_place(picture));
        });

        const [sets, walks, arrives] = [steps.from, steps.from + 2, steps.rise.to].map((time) => (
            at(places, Math.round(time / FRAME))
        ));

        expect(distance(sets ?? FRONT, BACK)).toBeLessThan(1.5);
        expect(distance(walks ?? BACK, BACK)).toBeGreaterThan(3);
        expect(distance(arrives ?? BACK, FRONT)).toBeLessThan(4.5);
    }, LONG);

    test.each([0, 1])('does not touch the ribbon of words (step %d)', async (after) => {
        const body = list_points(pair, () => true).filter((_, index) => index % SPARSE === 0);
        const gaps: number[] = [];
        let frames = 0;

        play(await ZeroCopy.load(library), [
            { seconds: 18, step: 2 },
            { seconds: 12, step: after },
        ], HD, (picture, { step }) => {
            frames += 1;

            if (step === 2) return;
            if (frames % RARE > 0) return;

            const ribbon = list_ribbon(picture);

            if (ribbon.length === 0) return;

            const places = body.map((point) => read_point(read_cast(picture, 1), pair, point));
            gaps.push(find_nearest(ribbon, places));
        });

        expect(gaps.length).toBeGreaterThan(2);
        expect(Math.min(...gaps)).toBeGreaterThan(0.6);
    }, LONG);
});
