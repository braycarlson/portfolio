import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { burst } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { count_seconds, darken, find_span } from '../engine/actors';
import { direct } from '../engine/direct';
import type { Sprite } from '../engine/moment';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import { find_film, find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { BAY, breathe, HARBOR, ROPE } from '../sets/harbor';
import { build, sort_deep } from '../sets/plants';

const BOTTLE_HALF = 13;
const EDGE = 150;
const FALLS = 9;
const FALL_SECONDS = 0.33;
const HIGH = 49;
const LANTERN = 176;
const PUSH = 5;
const REACH = 53;
const REST = 1.2;
const ROCK = 7;
const RUB = find_film('ellie', 'rub');
const FIRST = count_seconds(RUB, find_span(RUB, 'nears'));
const SECOND = count_seconds(RUB, find_span(RUB, 'again'));
const SEAT = 62;
const TILTS = 3;
const WALL_X = 40;
const WALL_Z = -46;
const WHOLE = count_seconds(RUB, find_span(RUB));
const STAND_Z = WALL_Z + 2;
const START = SEAT + REACH + BOTTLE_HALF;
const TIPS = SECOND + 0.3;
const LANDS = TIPS + FALL_SECONDS;

const MAMAS: readonly [Vector, Vector] = Object.freeze([[238, 0, 6], [222, 0, 10]]);

const PUSHER = write_script('ellie', [SEAT, STAND_Z], [
    { film: 'rub' },
    MOVES.settle,
    { ...MOVES.look_down, seconds: 1.7 },
    { ...MOVES.look_up, seconds: 2.4 },
    { ...MOVES.wash, seconds: 60 },
]);

const WATCHER = write_script('mamas', [0, 0], [
    { film: 'stand', seconds: LANDS },
    MOVES.fright,
    { film: 'stand', seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 0.8 },
        { look: 'calm', since: 3.4 },
    ]),
    plan_gestures([
        { film: 'startle', holds: 1.2, since: LANDS + 0.1 },
        { film: 'write', holds: 60, since: LANDS + 3.6 },
    ], [
        { look: 'low', since: 0.6 },
        { look: 'awe', since: TIPS - 0.2 },
    ]),
]);

export const SCENE = direct({
    area: 'town',
    camera: { focus: [20, 0, 0], tall: 480 },
    camera_narrow: { focus: [58, 0, 0], tall: 1000 },
    mood: MORNING,
    set: sort_deep([...HARBOR, ...build('town', [['quay', [WALL_X, 0, WALL_Z]]])]),
    steps: [
        { lasts: WHOLE + REST, show: push, still: 1.4 },
        { show: drop, still: 6.5 },
    ],
    water: BAY,
});

function drop(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const pose = perform(PUSHER, clock);

    return [
        ...stand_by(now),
        act({ ...pose, ledge: true, place: [pose.place[0], HIGH, STAND_Z] }),
        act({ ...perform(WATCHER, clock), place: choose_place(now, ...MAMAS) }),
        { sprites: fall(clock) },
        burst([EDGE + 22, 0, WALL_Z + 24], clock - LANDS),
        hang_on(ROPE, { ...flare('warm', clock - LANDS - 5.2), kind: 'round', x: LANTERN }, time),
    ];
}

function fall(clock: number): Sprite[] {
    assert(clock >= 0, 'the step time is negative');

    const place: Vector = [START + PUSH * 2, HIGH, STAND_Z + 1];

    if (clock < TIPS) return stand_bottle(place, clock, 1);

    if (clock < LANDS) {
        const share = (clock - TIPS) / FALL_SECONDS;
        const picture = Math.min(Math.floor(share * FALLS), FALLS - 1);

        return [{
            cast: 0,
            frame: find_thing('spill', `fall-${picture}`),
            place: [
                mix(place[0] + 6, EDGE + 22, share),
                mix(HIGH + 17, 12, share * share),
                mix(STAND_Z + 1, WALL_Z + 24, share),
            ],
            sheet: 'spill',
        }];
    }

    return [
        {
            cast: 0,
            frame: find_thing('spill', 'puddle'),
            place: [EDGE + 24, -2, WALL_Z + 22],
            sheet: 'spill',
        },
        ...[-16, 3, 21].map((off, index): Sprite => ({
            cast: 0,
            flip: index === 1,
            frame: find_thing('props', 'splinters'),
            place: [EDGE + 24 + off, 0, WALL_Z + 23 + index * 5],
            sheet: 'props',
        })),
    ];
}

function push(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const rubs = clock < WHOLE;

    return [
        ...stand_by(now),
        act({
            clock: rubs ? clock : time,
            film: rubs ? 'rub' : 'stand',
            ledge: true,
            place: [SEAT, HIGH, STAND_Z],
            sheet: 'ellie',
        }),
        act({
            clock: time,
            film: 'stand',
            place: choose_place(now, ...MAMAS),
            sheet: 'mamas',
        }),
        { sprites: stand_bottle([START, HIGH, STAND_Z + 1], clock, 0) },
        hang_on(ROPE, { ...OUT, kind: 'round', x: LANTERN }, time),
    ];
}

function rock(since: number): number {
    assert(Number.isFinite(since), 'the time since the push is not finite');

    if (since < 0) return 0;

    const tilt = Math.sin(since * ROCK * 2) * Math.exp(-since * 2.6) * TILTS;
    assert(Math.abs(tilt) <= TILTS, 'the tilt of the bottle exceeds the maximum');

    return tilt;
}

function stand_bottle([x, y, z]: Vector, clock: number, before: number): Sprite[] {
    assert(Number.isFinite(x + y + z), 'the position of the bottle is not finite');
    assert(clock >= 0, 'the step time is negative');
    assert(before >= 0, 'the number of earlier pushes is negative');

    const moved = smooth(FIRST, FIRST + 0.16, clock) + smooth(SECOND, SECOND + 0.16, clock);
    const last = before > 0 ? smooth(SECOND + 0.1, TIPS, clock) * TILTS : 0;
    const rocks = rock(clock - FIRST) + rock(clock - SECOND);
    const tilt = Math.round(clamp(rocks + last, -TILTS, TILTS));
    const across = Math.round(x + moved * PUSH);

    return [
        darken({ place: [across, z], share: 1, wide: BOTTLE_HALF }, y, 'ledge'),
        {
            cast: 0,
            frame: find_thing('spill', `tilt-${tilt + TILTS}`),
            place: [across, y, z],
            sheet: 'spill',
        },
    ];
}

function stand_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        breathe(time),
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-140, 0, 0], [-112, 0, 0]),
        ), time),
    ];
}
