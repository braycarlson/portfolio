import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { crawl, type Shell } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, hang, OUT } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry } from '../cast/party';
import { direct } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { wrap } from '../engine/wrap';
import { BOARD, LANE } from '../sets/lane';
import { FIREFLIES } from '../sets/woods';

const COMES = 1;
const FIELD = 1240;
const FROM = 520;
const LANES: readonly number[] = Object.freeze([-150, 84, -58, 112, -118, 70, -34]);
const RUN = 150;
const STARTLED = 0.9;
const STOPS = BOARD[0] - 14;
const WALK = 92;

const STOPPED = COMES + (FROM - STOPS) / WALK;

const LOOKER = write_script('ellie', [18, 26], [
    { ...MOVES.sit, seconds: STOPPED - 0.6 },
    { ...MOVES.look_down, seconds: 1.0 },
    { ...MOVES.look_up, seconds: 1.4 },
    { ...MOVES.look_down, seconds: 1.0 },
    { ...MOVES.sit, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 1.4 },
        { look: 'calm', since: 4.4 },
        { look: 'low', since: 7 },
        { look: 'calm', since: 9.4 },
    ]),
    plan_gestures([{ film: 'point', holds: 2.4, since: STOPPED - 0.2 }], [
        { look: 'low', since: COMES + 0.8 },
        { look: 'glad', since: STOPPED + 1.1 },
        { look: 'calm', since: STOPPED + 4.4 },
    ]),
]);

export const SCENE = direct({
    always: gather_round,
    area: 'forest',
    camera: { focus: [10, 0, 0], tall: 470 },
    camera_narrow: { focus: [40, 0, 0], tall: 860 },
    mood: DUSK,
    set: LANE,
    steps: [
        { show: run_past, still: 3 },
        { lasts: 13, show: compare, still: STOPPED + 1.2 },
    ],
});

function compare(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const leaves = STOPPED + 2.6;
    const came = clamp((clock - COMES) * WALK, 0, FROM - STOPS);
    const left = Math.max(0, clock - leaves) * RUN;
    const startled = clock > leaves - STARTLED ? clock < leaves : false;

    return [
        act(perform(LOOKER, clock)),
        crawl({
            flip: clock < leaves,
            place: [FROM - came + left, 0, 24],
            ...startled ? { pose: 'startled' as const } : {},
            shell: 'teal',
            way: came + left,
        }),
        hang({
            ...flare('warm', clock - STOPPED - 0.8),
            kind: 'oval',
            place: [BOARD[0] + 78, 224, BOARD[2]],
            time,
        }),
    ];
}

function gather_round(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { aspect, time } = now;
    const [x, y, z] = BOARD;

    return [
        { motes: [FIREFLIES] },
        {
            sprites: [{
                cast: 0,
                frame: find_thing('props', 'drawing'),
                place: [x, y + 109, z + 2],
                sheet: 'props',
            }],
        },
        carry(gesture(at(GESTURES, now.step), now, [aspect > 1 ? -196 : -110, 0, -20]), time),
        act({ clock: time + 3, ...MOVES.sit, place: [-86, 0, 8], sheet: 'mamas' }),
    ];
}

function run_past(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const beetles = LANES.map((z, index): Part => {
        const back = index % 2 === 1;
        const speed = 58 + index * 13 % 40;
        const way = speed * (now.clock + 0.8 * Math.sin(now.clock * 0.9 + index * 2)) + index * 330;
        const x = wrap(back ? -way : way, FIELD) - FIELD / 2;
        const shell: Shell = index % 3 === 0 ? 'plum' : 'teal';

        return crawl({ flip: back, place: [x, 0, z], shell, way: way + FIELD });
    });

    return [
        act({ clock: now.clock, ...MOVES.look_around, place: [18, 0, 26], sheet: 'ellie' }),
        ...beetles,
        hang({
            ...OUT,
            kind: 'oval',
            place: [BOARD[0] + 78, 224, BOARD[2]],
            time: now.time,
        }),
    ];
}
