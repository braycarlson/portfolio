import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT } from '../cast/lanterns';
import { find_strike, MOVES } from '../cast/moves';
import { act } from '../cast/party';
import { direct } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { find_passage, perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { attend, BANK, BURROWS, hang_row, lodge } from '../sets/bank';

const FAILED = 3;
const FIRST = 2;
const GLOW = 0.4;
const PAWS = 34;
const REACH = 65;

const FOLLOWER = write_script('mamas', [-640, -8], [
    { ...MOVES.hurry, to: [612, -8] },
    { film: 'stand', seconds: 60 },
]);

const HUNTER = write_script('ellie', [-REACH - PAWS, 22], [
    MOVES.lurk,
    MOVES.wiggle,
    MOVES.leap,
    MOVES.sit_back,
    { ...MOVES.look_up, seconds: 60 },
]);

const RUNNER = write_script('ellie', [-520, 22], [
    { ...MOVES.hurry, to: [560, 22] },
    { film: 'stand', seconds: 60 },
]);

const CAUGHT = find_strike(HUNTER);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'point', holds: 0.7, since: 1 }], [
        { look: 'low', since: 0.4 },
        { look: 'glad', since: CAUGHT + GLOW + 0.2 },
        { look: 'calm', since: CAUGHT + 4 },
    ]),
    plan_gestures([{
        film: 'cheer',
        holds: 1.24,
        since: find_passage(RUNNER, at(BURROWS, BURROWS.length - 1) - PAWS) + GLOW,
    }], [
        { look: 'low', since: 0.3 },
        { look: 'glad', since: find_passage(RUNNER, at(BURROWS, 1)) + GLOW },
    ]),
    plan_gestures([{ film: 'startle', holds: 4, since: 0.5 }], [
        { look: 'worry', since: 0 },
        { look: 'calm', since: 9 },
    ]),
]);

export const SCENE = direct({
    always: encourage,
    area: 'forest',
    camera: { focus: [-30, 0, 0], tall: 450 },
    camera_narrow: { focus: [-40, 0, 0], tall: 960 },
    mood: DUSK,
    set: BANK,
    steps: [
        { lasts: 11, show: catch_one, still: 2.2 },
        { lasts: 7, show: catch_row, still: 2.6 },
        { show: point_out, still: 2 },
    ],
});

function encourage(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return attend(now, undefined, at(GESTURES, now.step));
}

function catch_one(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    const lights = BURROWS.map((_, index) => (
        index === FIRST ? flare('warm', clock - CAUGHT - GLOW) : OUT
    ));

    return [
        act(perform(HUNTER, clock)),
        act({ clock: time, ...MOVES.look_around, place: [-208, 0, -14], sheet: 'mamas' }),
        lodge({ caught: CAUGHT, comes: 0.9, index: FIRST, shell: 'teal' }, clock),
        ...hang_row(lights, time),
    ];
}

function catch_row(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const times = BURROWS.map((x) => find_passage(RUNNER, x - PAWS));

    return [
        act(perform(RUNNER, clock)),
        act(perform(FOLLOWER, clock)),
        ...times.map((caught, index) => lodge({
            caught,
            comes: caught - 1,
            index,
            shell: index % 2 === 0 ? 'teal' : 'plum',
        }, clock)),
        ...hang_row(times.map((caught) => flare('warm', clock - caught - GLOW)), time),
    ];
}

function point_out(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const x = at(BURROWS, FAILED);

    const lights = BURROWS.map((_, index) => ({
        color: index === FAILED ? 'red' as const : 'warm' as const,
        share: 1,
    }));

    return [
        act({ clock: time, ...MOVES.look_down, place: [x - 92, 0, 18], sheet: 'ellie' }),
        act({ clock: time, ...MOVES.look_around, place: [x - 190, 0, -10], sheet: 'mamas' }),
        lodge({ comes: -1, index: FAILED, shell: 'plum' }, clock),
        ...hang_row(lights, time),
    ];
}
