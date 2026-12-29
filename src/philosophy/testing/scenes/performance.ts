import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { swing } from '../cast/clockwork';
import { flare } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { stand_post } from '../cast/posts';
import { walk_clock } from '../engine/actors';
import { direct } from '../engine/direct';
import type { Sprite } from '../engine/moment';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { BAY, breathe, HARBOR } from '../sets/harbor';
import { sort_deep } from '../sets/plants';

const ARCH_X = 16;
const ARCH_Z = -140;
const BEAT = 1.66;
const DROP = 14;
const FAST = 207.5;
const FLAGS = 4;
const HOOK = 167;
const LAP = 4;
const LAP_LATE = 7;
const LATE = 2.5;
const LIMIT: Vector = Object.freeze([104, 0, -34] as const);
const LONG_AGO = 60;
const PACES: readonly number[] = Object.freeze([1, 0.953, 1.055]);
const PICTURES = 4;
const SLOW = 110;
const SOON = 1.5;
const START = -185;
const SWING = 12;
const TRACK = 38;
const WAVES = 7;

const ARCH: Sprite = Object.freeze({
    frame: find_thing('props', 'arch'),
    place: [ARCH_X, 0, ARCH_Z] as const,
    sheet: 'props',
});

const RUNS: readonly number[] = Object.freeze(PACES.map((pace) => START + FAST * pace * BEAT));

export const SCENE = direct({
    always: keep_time,
    area: 'town',
    camera: { focus: [0, 0, 0], tall: 500, wide: 740 },
    camera_narrow: { focus: [6, 0, 0], tall: 940 },
    mood: MORNING,
    set: sort_deep([...HARBOR, ARCH]),
    steps: [
        { lasts: LAP * BEAT, show: run_again, still: 4.6 },
        { lasts: LAP_LATE * BEAT, show: run_slower, still: 7 },
    ],
    water: BAY,
});

function keep_time(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const angle = SWING * Math.cos(clock / BEAT * Math.PI * 2);

    return [
        breathe(time),
        { sprites: [swing([ARCH_X, HOOK, ARCH_Z + 1], angle, 'short')] },
        carry({
            clock: time,
            film: 'write',
            part: 'hold',
            place: choose_place(now, [-224, 0, -20], [-140, 0, -64]),
        }, time),
        act({
            clock: time,
            ...MOVES.loaf,
            place: choose_place(now, [-330, 0, 8], [-84, 0, 78]),
            sheet: 'mamas',
        }),
    ];
}

function plant(x: number, since: number, color: 'red' | 'warm', time: number): Part {
    assert(Number.isFinite(x), 'the x coordinate of the flag is not finite');
    assert(Number.isFinite(since), 'the time since the flag was planted is not finite');
    assert(time >= 0, 'the time is negative');

    if (since < 0) return {};

    const high = Math.round(DROP * (1 - smooth(0, 0.16, since)));
    const picture = Math.floor(time * WAVES + x) % PICTURES;

    return {
        contacts: [{ place: [x - 10, FLAGS], share: 0.5, wide: 7 }],

        sprites: [{
            frame: find_thing('common', `flag-${color}-${picture}`),
            place: [x, high, FLAGS],
            sheet: 'common',
        }],
    };
}

function run(clock: number, speed: number, crosses: number): Part {
    assert(clock >= 0, 'the step time is negative');
    assert(speed > 0, 'the speed of the run is not positive');
    assert(crosses > 0, 'the number of beats to the start line is not positive');

    const film = speed > SLOW ? 'gallop' : 'trot';
    const way = clock * speed;

    return act({
        clock: walk_clock('ellie', film, way),
        film,
        place: [START - crosses * BEAT * speed + way, 0, TRACK],
        sheet: 'ellie',
    });
}

function run_again(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const today = Math.round((time - clock) / (LAP * BEAT)) % PACES.length;

    return [
        run(clock, FAST * at(PACES, today), SOON),
        ...RUNS.map((x, index) => (
            plant(x, index === today ? clock - (SOON + 1) * BEAT : LONG_AGO, 'warm', time)
        )),
    ];
}

function run_slower(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const over = clock - (LATE + 1) * BEAT;

    return [
        run(clock, SLOW, LATE),
        ...RUNS.map((x) => plant(x, LONG_AGO, 'warm', time)),
        plant(START + SLOW * BEAT, over, 'red', time),
        stand_post(LIMIT, over < 0 ? { color: 'warm', share: 1 } : flare('red', over), time),
    ];
}
