import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { plan_gestures, type Gestures } from '../cast/gestures';
import { flare, type Light } from '../cast/lanterns';
import { find_strike, MOVES } from '../cast/moves';
import { act } from '../cast/party';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { BURROWS, lodge } from '../sets/bank';
import { brave, hang_out, SNOWBANK } from '../sets/snowbank';

const COMES = 0.9;
const GLOW = 0.4;
const NEAR: Vector = Object.freeze([-78, 0, -58] as const);
const NEWEST = 4;
const PAWS = 34;
const REACH = 65;

const HUNTER = write_script('mamas', [at(BURROWS, NEWEST) - REACH - PAWS, 22], [
    MOVES.lurk,
    MOVES.wiggle,
    MOVES.leap,
    MOVES.sit_back,
    { ...MOVES.look_up, seconds: 60 },
]);

const WATCHER = write_script('mamas', [at(BURROWS, NEWEST) - REACH, 22], [
    { ...MOVES.sit, seconds: 1.1 },
    { ...MOVES.look_up, seconds: 1.6 },
    { ...MOVES.look_down, seconds: 60 },
]);

const CAUGHT = find_strike(HUNTER);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{
        film: 'write',
        holds: 4.4,
        since: CAUGHT + 0.9,
    }], [
        { look: 'low', since: 0.4 },
        { look: 'glad', since: CAUGHT + 0.2 },
    ]),
    plan_gestures([{ film: 'point', holds: 2.8, since: COMES + 0.4 }], [
        { look: 'awe', since: COMES },
        { look: 'worry', since: COMES + 1.4 },
    ]),
]);

export const SCENE = direct({
    always: attend_closely,
    area: 'mountains',
    camera: { focus: [-30, 0, 0], tall: 450 },
    camera_narrow: { focus: [88, 0, 0], tall: 960 },
    mood: NIGHT,
    set: SNOWBANK,
    steps: [
        { lasts: 11, show: catch_it, still: 6 },
        { lasts: 9, show: come_back, still: 2.4 },
    ],
});

function attend_closely(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return brave(now, NEAR, at(GESTURES, now.step));
}

function catch_it(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return [
        act(perform(HUNTER, clock)),
        act({ clock: time, ...MOVES.look_around, place: [-20, 0, -14], sheet: 'ellie' }),
        lodge({ caught: CAUGHT, comes: COMES, index: NEWEST, shell: 'plum' }, clock),
        ...hang_out(light_row(flare('warm', clock - CAUGHT - GLOW)), time),
    ];
}

function come_back(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const light = clock < COMES ? flare('warm', 9) : flare('red', clock - COMES);

    return [
        act(perform(WATCHER, clock)),
        act({ clock: time, ...MOVES.look_around, place: [-20, 0, -14], sheet: 'ellie' }),
        lodge({ comes: COMES, index: NEWEST, shell: 'plum' }, clock),
        ...hang_out(light_row(light), time),
    ];
}

function light_row(newest: Light): Light[] {
    assert(newest.share >= 0, 'the light level of the newest lantern is negative');

    return BURROWS.map((_, index) => (index === NEWEST ? newest : flare('warm', 9)));
}
