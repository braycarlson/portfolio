import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    add,
    at,
    distance,
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { pick_grip, type Curl, type Grip, type Side } from '../engine/figure';
import { load_scene } from '../scenes';
import { Crew, HAUL } from '../scenes/nouns-and-verbs/crew';
import { find_rod_near, list_strains, read_bends, type Rod } from './arms';
import { create_library } from './fakes';
import { find_within, read_fixed, read_joint, read_tip } from './joints';
import { list_points, load_skin, read_point } from './skin';
import { find_room, pick_solid, read_places } from './solid';
import { play_run, read_cast } from './stage';
import address from '../scenes/nouns-and-verbs/cast.bin?url';
import layout from '../scenes/nouns-and-verbs/cast.json';

const APART = 0.25;
const ARMS = Object.freeze(['Arm', 'Finger', 'Hand', 'Twist']);
const FINGERS = Object.freeze([0, 1, 2, 3, 4]);
const FRAME = 1 / 30;
const GOAL: Vector = Object.freeze([9, 15, 1] as const);
const HELD = 0.33;
const LONG = 60_000;
const ROPE: Rod = Object.freeze([add(HAUL, [0, 5, 0]), add(HAUL, [0, 25, 0])] as const);
const ROPE_THICK = 0.075;
const SIDES = Object.freeze(['Left', 'Right'] as const);
const SEEN = 0.05;
const SLACK = 10;
const STEADY = 8;
const TORCH_LONG = 1.2;

const TRIPS = Object.freeze([
    { seconds: 8, step: 0 },
    { seconds: 3, step: 1 },
    { seconds: 3, step: 0 },
    { seconds: 0.3, step: 1 },
    { seconds: 3, step: 0 },
    { seconds: 3, step: 2 },
    { seconds: 3, step: 0 },
]);

const VISITS = Object.freeze([
    { back: false, seconds: 14, step: 0 },
    { back: false, seconds: 14, step: 1 },
    { back: false, seconds: 12, step: 2 },
    { back: true, seconds: 3, step: 0 },
    { back: true, seconds: 3, step: 2 },
]);

const library = create_library();
const cast = await library.load(layout, address);
const skin = await load_skin(layout, address);

afterAll(() => { mock.restore(); });

function create_grip(tilt: number, bend: number): Grip {
    assert(Number.isFinite(tilt), 'the tilt is not finite');
    assert(Number.isFinite(bend), 'the bend is not finite');

    const curls = FINGERS.map((): Curl => [bend, bend, bend, 0]);

    return { back: bend, curls, depth: bend, spread: bend, thumb: [bend, bend], tilt };
}

function haul(watch: (pulls: number) => void): void {
    assert(typeof watch === 'function', 'the watch callback is not a function');
    assert(cast.layout.rigs?.length === 1, 'the cast does not have 1 rig');

    const crew = new Crew(cast);
    cast.pin('haul', [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0], HAUL);

    for (let turn = 0; turn < 200 + STEADY; turn += 1) {
        const pulls = Math.max(0, turn - STEADY) * 0.02;
        crew.play(turn * FRAME, { goal: GOAL, lit: 0, pulls });

        if (turn >= STEADY) watch(pulls);
    }
}

function is_hand(lead: string, side: Side): boolean {
    assert(lead.length > 0, 'the bone name is empty');
    assert(side.length > 0, 'the side is empty');

    return lead === `${side}Hand` || lead.startsWith(`${side}Finger`);
}

function is_pulling(side: Side, pulls: number): boolean {
    assert(side.length > 0, 'the side is empty');
    assert(pulls >= 0, 'the number of pulls is negative');

    return (Math.floor(pulls) % 2 === 0) === (side === 'Right');
}

function read_across([tail, head]: Rod, place: Vector): Vector {
    assert(is_vector(tail, head), 'the ends of the rod are not valid vectors');
    assert(is_vector(place), 'the position is not a valid vector');

    const along = normalize(subtract(head, tail));
    const off = subtract(place, tail);

    return normalize(subtract(off, scale(along, dot(off, along))));
}

test('the arm joints of the stagehand remain within their limits on all steps', async () => {
    const scene = await load_scene('nouns-and-verbs', library);
    const strains: string[] = [];
    let started = 0;

    for (const { back, seconds, step } of VISITS) {
        started = play_run(scene, { frame: FRAME, seconds, started, step }, (picture, since) => {
            for (const side of SIDES) {
                const bends = read_bends(read_cast(picture, 0), '', side);
                const slack = back && since < 1 ? SLACK : 0;
                strains.push(...list_strains(bends, slack));
            }
        });
    }

    expect(strains).toEqual([]);
}, LONG);

describe('the hands on the rope', () => {
    test('the fingertips of the pulling hand are close to the rope', () => {
        haul((pulls) => {
            for (const side of SIDES.filter((name) => is_pulling(name, pulls))) {
                for (const finger of FINGERS) {
                    const tip = read_tip(cast, '', side, finger);
                    expect(find_rod_near(ROPE, tip)).toBeLessThan(HELD);
                }
            }
        });
    });

    test('the free hand does not touch the rope on the way up', () => {
        haul((pulls) => {
            if (Math.abs(pulls % 1 - 0.43) > 0.15) return;

            for (const side of SIDES.filter((name) => !is_pulling(name, pulls))) {
                const points = list_points(skin, (lead) => is_hand(lead, side));
                const gaps = points.map((point) => (
                    find_rod_near(ROPE, read_point(cast, skin, point))
                ));
                expect(Math.min(...gaps)).toBeGreaterThan(ROPE_THICK + 0.05);
            }
        });
    });

    test('the hands do not touch each other', () => {
        haul((pulls) => {
            if (Math.round(pulls * 50) % 4 !== 0) return;

            const places = read_places(cast, skin);
            const [left, right] = SIDES.map((side) => (
                pick_solid(skin, places, (lead) => is_hand(lead, side))
            ));
            assert(left !== undefined, 'the left hand is missing');
            assert(right !== undefined, 'the right hand is missing');

            expect([pulls, find_room(left, right, APART)]).toEqual([pulls, APART]);
        });
    }, LONG);
});

test('the cigarette does not touch the arms', () => {
    const { ember } = layout.spots;
    const [across, high, deep] = ember.place;
    assert(across !== undefined, 'the x coordinate of the ember is missing');
    assert(high !== undefined, 'the y coordinate of the ember is missing');
    assert(deep !== undefined, 'the z coordinate of the ember is missing');

    const points = list_points(skin, (lead) => ARMS.some((part) => lead.includes(part)));

    haul((pulls) => {
        const lips = read_fixed(cast, 'Head', [across + 0.36, high + 0.12, deep - 0.78]);
        const cigarette: Rod = [lips, cast.read_drawn('ember')];
        const gaps = points.map((point) => find_rod_near(cigarette, read_point(cast, skin, point)));

        expect([pulls, Math.min(...gaps) > 0.25]).toEqual([pulls, true]);
    });
}, LONG);

test('the fingers and the thumb are on opposite sides of the flashlight', async () => {
    const scene = await load_scene('nouns-and-verbs', library);

    play_run(scene, { frame: FRAME, seconds: 14, started: 0, step: 0 }, (picture, since) => {
        if (since < 1.5) return;

        const seen = read_cast(picture, 0);
        const rod: Rod = [
            read_fixed(seen, 'torch', [0, -TORCH_LONG, 0]),
            read_fixed(seen, 'torch', [0, TORCH_LONG, 0]),
        ];
        const thumb = read_across(rod, read_tip(seen, '', 'Right', 0));
        const middle = read_across(rod, read_joint(seen, '', 'RightFinger32'));

        for (const finger of FINGERS) {
            expect(find_rod_near(rod, read_tip(seen, '', 'Right', finger))).toBeLessThan(HELD);
        }

        expect(dot(thumb, middle)).toBeLessThan(0);
    });
});

test('the flashlight is in the hand or at rest on the hip while the scene is lit', async () => {
    const scene = await load_scene('nouns-and-verbs', library);
    const flown: string[] = [];
    let carried = 0;
    let held = 0;
    let started = 0;
    let stowed: Vector | null = null;

    for (const { seconds, step } of TRIPS) {
        const run = { frame: FRAME / 2, seconds, started, step };

        started = play_run(scene, run, (picture, since) => {
            const seen = read_cast(picture, 0);
            const rod: Rod = [
                read_fixed(seen, 'torch', [0, -TORCH_LONG, 0]),
                read_fixed(seen, 'torch', [0, TORCH_LONG, 0]),
            ];
            const gaps = FINGERS.map((finger) => (
                find_rod_near(rod, read_tip(seen, '', 'Right', finger))
            ));
            const place = find_within(seen, at(rod, 0), 'Hips');
            const moved = stowed === null ? 0 : distance(place, stowed);
            stowed = place;

            if (picture.front < SEEN) return;

            if (Math.max(...gaps) < HELD) {
                held += 1;

                return;
            }

            carried += 1;

            if (moved > 0.02) flown.push(`${step} at ${since.toFixed(2)}: ${moved.toFixed(2)}`);
        });
    }

    expect(flown).toEqual([]);
    expect(held).toBeGreaterThan(600);
    expect(carried).toBeGreaterThan(200);
}, LONG);

describe('pick_grip', () => {
    const grips = [create_grip(10, 0), create_grip(-10, 40), create_grip(-30, 100)];

    test.each([
        [10, 0],
        [5, 10],
        [0, 20],
        [-10, 40],
        [-20, 70],
        [-30, 100],
    ])('interpolates between the two nearest grips at %d degrees', (tilt, bend) => {
        const { back, curls, depth, spread, thumb, tilt: turned } = pick_grip(grips, tilt);

        expect(turned).toBeCloseTo(tilt, 9);
        expect([back, depth, spread, ...thumb]).toEqual([bend, bend, bend, bend, bend]);
        expect(curls).toEqual(FINGERS.map(() => [bend, bend, bend, 0]));
    });

    test('returns the first or the last grip for a tilt out of range', () => {
        expect(pick_grip(grips, 80)).toEqual(at(grips, 0));
        expect(pick_grip(grips, -80)).toEqual(at(grips, 2));
    });

    test('throws for an invalid tilt, a single grip or an incorrect order', () => {
        expect(() => pick_grip(grips, Number.NaN)).toThrow();
        expect(() => pick_grip(grips.slice(1, 2), 0)).toThrow();
        expect(() => pick_grip(grips.toReversed(), 0)).toThrow();
    });
});
