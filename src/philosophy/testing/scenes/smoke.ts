import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, hang, OUT, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { rise } from '../cast/smoke';
import { direct } from '../engine/direct';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import { BAY, breathe } from '../sets/harbor';
import { CHIMNEYS, COUNT, GABLES, STREET } from '../sets/street';

const COLD = 2;
const FIRST = 0.5;
const GAP = 0.8;
const LIGHTS = 0.5;
const NEVER = -1;

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'glad', since: FIRST + GAP * CHIMNEYS.length + LIGHTS },
        { look: 'calm', since: FIRST + GAP * CHIMNEYS.length + LIGHTS + 3.4 },
    ]),
    plan_gestures([{ film: 'startle', holds: 4, since: FIRST + COLD * GAP + LIGHTS + 0.2 }], [
        { look: 'worry', since: FIRST + COLD * GAP + LIGHTS },
    ]),
]);

export const SCENE = direct({
    always: gather_round,
    area: 'town',
    camera: { focus: [40, 0, 0], tall: 610 },
    camera_narrow: { focus: [56, 0, 0], tall: 1060 },
    mood: MORNING,
    set: STREET,
    steps: [
        { show: light_all, still: 7 },
        { show: stop_there, still: 7 },
    ],
    water: BAY,
});

function gather_round(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        breathe(time),
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-150, 0, 0], [-104, 0, -10]),
        ), time),
        act({
            clock: time,
            ...MOVES.look_up,
            place: choose_place(now, [-30, 0, 26], [-12, 0, 30]),
            sheet: 'mamas',
        }),
        act({
            clock: time + 5,
            ...MOVES.look_up,
            place: choose_place(now, [-262, 0, 14], [82, 0, 16]),
            sheet: 'ellie',
        }),
    ];
}

function hang_out(index: number, light: Light, time: number): Part {
    assert(index < COUNT, 'the house index is out of range');
    assert(light.share >= 0, 'the light level of the lantern is negative');
    assert(time >= 0, 'the time is negative');

    const place: Vector = at(GABLES, index);

    return hang({ ...light, kind: index % 2 === 0 ? 'drop' : 'round', place, time });
}

function light_all(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return CHIMNEYS.flatMap((place, index) => {
        const since = clock - FIRST - index * GAP;

        return [rise(place, since), hang_out(index, flare('warm', since - LIGHTS), time)];
    });
}

function stop_there(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return CHIMNEYS.flatMap((place, index) => {
        const since = index < COLD ? clock - FIRST - index * GAP : NEVER;
        const asked = clock - FIRST - COLD * GAP - LIGHTS;
        const light = index < COLD ? flare('warm', since - LIGHTS) : OUT;

        return [
            rise(place, since),
            hang_out(index, index === COLD ? flare('red', asked) : light, time),
        ];
    });
}
