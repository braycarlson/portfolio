import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { plan_gestures, type Gestures } from '../cast/gestures';
import type { Color, Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act } from '../cast/party';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import { BURROWS } from '../sets/bank';
import { brave, hang_out, SNOWBANK } from '../sets/snowbank';

const FLAKY = 3;
const PASS_SECONDS = 9;
const PASS_SPEED = 62;
const TURNS: readonly number[] = Object.freeze([0, 1.3, 1.5, 1.9, 2.0, 3.4, 3.7, 4.6, 4.8, 6.1]);
const TURNS_SECONDS = 6.6;

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'think', holds: 60, since: 1.6 }], [
        { look: 'awe', since: 0.5 },
    ]),
    plan_gestures([], [
        { look: 'worry', since: 1.6 },
        { look: 'calm', since: 6 },
    ]),
]);

export const SCENE = direct({
    always: wonder,
    area: 'mountains',
    camera: { focus: [-30, 0, 0], tall: 450 },
    camera_narrow: { focus: [10, 0, 0], tall: 960 },
    mood: NIGHT,
    set: SNOWBANK,
    steps: [
        { show: change, still: 1.7 },
        { lasts: PASS_SECONDS, show: ignore, still: 4.2 },
    ],
});

function wonder(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return brave(now, undefined, at(GESTURES, now.step));
}

function change(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const turn = TURNS.filter((start) => start <= clock % TURNS_SECONDS).length;
    const x = at(BURROWS, FLAKY);

    return [
        act({ clock: time, ...MOVES.look_up, place: [x - 74, 0, 18], sheet: 'ellie' }),
        act({ clock: time, ...MOVES.look_around, place: [x - 190, 0, -10], sheet: 'mamas' }),
        ...hang_out(light_row(turn % 2 === 0 ? 'red' : 'warm'), time),
    ];
}

function ignore(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const x = at(BURROWS, FLAKY);
    const way = clock * PASS_SPEED;

    return [
        act({ clock: time, ...MOVES.wash, place: [x - 74, 0, 18], sheet: 'ellie' }),
        act({ clock: time, ...MOVES.loaf, place: [x - 190, 0, -10], sheet: 'mamas' }),
        crawl({ place: [mix(x - 150, x + 408, clock / PASS_SECONDS), 0, -52], shell: 'teal', way }),
        ...hang_out(light_row('red'), time),
    ];
}

function light_row(color: Color): Light[] {
    assert(color !== 'grey', 'the color of the lantern is grey, not red or warm');

    return BURROWS.map((_, index) => ({ color: index === FLAKY ? color : 'warm', share: 1 }));
}
