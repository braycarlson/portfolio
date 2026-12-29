import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { direct } from '../engine/direct';
import { GLOW } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { glimmer } from '../sets/caves';
import { CAUSEWAY, LAGOON, ROPE } from '../sets/lagoon';

const COMES = 2.2;
const PLACES: readonly Vector[] = Object.freeze([
    [112, 0, 46],
    [172, 0, 50],
    [234, 0, 47],
]);

const MIRROR = write_script('ellie', [20, 30], [
    { ...MOVES.sit, seconds: 1.8 },
    { ...MOVES.look_down, seconds: 3.6 },
    MOVES.tilt,
    { ...MOVES.look_down, seconds: 2.4 },
    MOVES.look_around,
]);

const LOOKER = write_script('ellie', [20, 30], [
    { ...MOVES.sit, seconds: COMES + 0.4 },
    { ...MOVES.look_down, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 1.6 },
        { look: 'calm', since: 5.4 },
        { look: 'glad', since: 8 },
        { look: 'calm', since: 10.6 },
    ]),
    plan_gestures([{ film: 'raise', holds: 7, since: COMES + 0.6 }], [
        { look: 'low', since: 0.4 },
        { look: 'awe', since: COMES + 0.1 },
        { look: 'worry', since: COMES + 1.4 },
    ]),
]);

export const SCENE = direct({
    always: gather_round,
    area: 'caves',
    camera: { focus: [0, -64, 0], tall: 500 },
    camera_narrow: { focus: [84, -90, 0], tall: 940 },
    mood: GLOW,
    set: LAGOON,
    steps: [
        { show: agree, still: 3 },
        {
            camera: { focus: [62, -40, 0], tall: 400, wide: 604 },
            camera_narrow: { focus: [84, -80, 0], tall: 900 },
            lasts: 12,
            show: differ,
            still: 5,
        },
    ],
    water: CAUSEWAY,
});

function agree(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return [
        act(perform(MIRROR, clock)),
        hang_on(ROPE, { ...flare('warm', 9), kind: 'round', x: 208 }, time),
    ];
}

function differ(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const light = clock < COMES ? flare('warm', 9) : flare('red', clock - COMES);
    const [x, y, z] = at(PLACES, 2);
    const { sprites = [] } = crawl({ place: [x, y, z], shell: 'plum', way: wander(clock, 2) });

    return [
        act(perform(LOOKER, clock)),
        hang_on(ROPE, { ...light, kind: 'round', x: 208 }, time),
        ...clock < COMES
            ? []
            : [{ sprites: sprites.map((sprite) => ({ ...sprite, reflection: true })) }],
    ];
}

function gather_round(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-98, 0, 8], [-44, 0, -4]),
        ), time),
        act({
            clock: time + 2,
            ...MOVES.look_around,
            place: choose_place(now, [-196, 0, 24], [-82, 0, 34]),
            sheet: 'mamas',
        }),
        ...PLACES.slice(0, 2).map((place, index) => crawl({
            flip: index === 1,
            place: [place[0] + 6 * Math.sin(time * 0.8 + index * 2), place[1], place[2]],
            shell: index === 0 ? 'teal' : 'plum',
            way: wander(time, index),
        })),
        glimmer(time),
    ];
}

function wander(time: number, index: number): number {
    assert(time >= 0, 'the time is negative');
    assert(index >= 0, 'the beetle index is negative');

    return 40 + 6 * Math.sin(time * 0.8 + index * 2);
}
