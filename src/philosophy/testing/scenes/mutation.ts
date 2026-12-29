import { assert } from '@/assert';
import { clamp, mix } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { burst, crawl, steer, type Beetle } from '../cast/beetles';
import { plan_gestures, type Gestures } from '../cast/gestures';
import { flare } from '../cast/lanterns';
import { count_move, find_strike, MOVES } from '../cast/moves';
import { act } from '../cast/party';
import type { Post } from '../cast/paths';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { BURROWS } from '../sets/bank';
import { brave, hang_out, SNOWBANK } from '../sets/snowbank';

const FROM = -250;
const HUNTER_AT = 40;
const LANE = 62;
const PAWS = 34;
const REACH = 65;
const SPEED = 58;
const TO = 430;

const CAUGHT_AT = HUNTER_AT + REACH + PAWS;
const COMES = 0.4;
const HIDEOUT = Object.freeze<Post>({ deep: 24, place: [HUNTER_AT, LANE], wide: 58 });

const STRIKES = COMES + (CAUGHT_AT - FROM) / SPEED - 0.22;
const SPRINGS = count_move('mamas', MOVES.wiggle) + count_move('mamas', MOVES.strike);

const HUNTER = write_script('mamas', [HUNTER_AT, LANE], [
    { ...MOVES.lurk, seconds: STRIKES - SPRINGS },
    MOVES.wiggle,
    MOVES.leap,
    MOVES.sit_back,
    { ...MOVES.sit, seconds: 60 },
]);

const CAUGHT = find_strike(HUNTER);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 1.6 },
        { look: 'awe', since: 5.6 },
        { look: 'worry', since: 7 },
    ]),
    plan_gestures([], [
        { look: 'worry', since: 0 },
        { look: 'calm', since: 8 },
    ]),
    plan_gestures([{ film: 'cheer', holds: 1.24, since: CAUGHT + 0.5 }], [
        { look: 'low', since: 1.6 },
        { look: 'glad', since: CAUGHT + 0.2 },
    ]),
]);

export const SCENE = direct({
    always: cheer_on,
    area: 'mountains',
    camera: { focus: [-30, 0, 0], tall: 450 },
    camera_narrow: { focus: [10, 0, 0], tall: 960 },
    mood: NIGHT,
    set: SNOWBANK,
    steps: [
        { lasts: COMES + (TO - FROM) / SPEED, show: let_in, still: 4.5 },
        { show: survive, still: 2 },
        { lasts: at(HUNTER.starts, 4) + 5, show: catch_it, still: at(HUNTER.starts, 2) - 0.4 },
    ],
});

function cheer_on(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return brave(now, undefined, at(GESTURES, now.step));
}

function catch_it(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const last = (CAUGHT - COMES) * SPEED;

    return [
        act(perform(HUNTER, clock)),
        act({ clock: time, ...MOVES.loaf, place: [-60, 0, -10], sheet: 'ellie' }),
        clock < CAUGHT
            ? crawl(steer(wander(clamp((clock - COMES) * SPEED, 0, last)), [HIDEOUT]))
            : burst([FROM + last, 0, LANE], clock - CAUGHT),
        ...hang_out(BURROWS.map(() => flare('warm', 9)), time),
    ];
}

function let_in(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return [...sleep(time), crawl(wander(clamp((clock - COMES) * SPEED, 0, TO - FROM)))];
}

function sleep(time: number): Part[] {
    assert(time >= 0, 'the time is negative');

    return [
        act({ clock: time, ...MOVES.nap, place: [HUNTER_AT, 0, 18], sheet: 'mamas' }),
        act({ clock: time, ...MOVES.asleep, place: [-60, 0, -10], sheet: 'ellie' }),
        ...hang_out(BURROWS.map(() => flare('warm', 9)), time),
    ];
}

function survive(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const way = Math.min(clock * SPEED, 60);
    const place: Vector = [mix(CAUGHT_AT - 90, CAUGHT_AT - 30, way / 60), 0, LANE];

    return [...sleep(time), crawl({ place, shell: 'plum', way })];
}

function wander(way: number): Beetle {
    assert(way >= 0, 'the distance covered by the beetle is negative');

    return { place: [FROM + way, 0, LANE], shell: 'plum', way };
}
