import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, type Kind } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { HIGH_ROPE, SNOW } from '../sets/peaks';
import { bar, GATE, light_gate, SUMMIT } from '../sets/summit';

const BEGINS = 0.9;
const FAILED = 4;
const GAP = 0.55;
const GOLD: Vector = Object.freeze([2.3, 1.36, 0.52] as const);
const LANTERNS = 7;
const OPENS = 1.7;
const SEAT = Object.freeze([-46, 14] as const);

const KINDS: readonly Kind[] = Object.freeze([
    'round',
    'oval',
    'drop',
    'wide',
    'round',
    'oval',
    'drop',
]);

const ENDS = BEGINS + GAP * (LANTERNS - 1);
const OPENS_AT = ENDS + 0.7;

const RUNNER = write_script('ellie', SEAT, [
    { ...MOVES.look_up, seconds: OPENS_AT + 0.6 },
    MOVES.rise,
    { film: 'trot', to: [GATE[0] - 6, -84] },
    MOVES.settle,
    { ...MOVES.sit, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'cheer', holds: 1.24, since: OPENS_AT + OPENS }], [
        { look: 'glad', since: ENDS + 0.2 },
        { look: 'calm', since: OPENS_AT + 7 },
    ]),
    plan_gestures([{ film: 'think', holds: 60, since: ENDS + 0.8 }], [
        { look: 'worry', since: BEGINS + GAP * FAILED + 0.1 },
    ]),
]);

export const SCENE = direct({
    always: stand_by,
    area: 'mountains',
    camera: { focus: [-20, 0, 0], tall: 480 },
    camera_narrow: { focus: [58, 0, 0], tall: 930 },
    mood: NIGHT,
    set: SUMMIT,
    sharp: -155,
    steps: [
        { lasts: OPENS_AT + 9, show: open_up, still: OPENS_AT + 6 },
        { show: stay_shut, still: 7 },
    ],
});

function hang_seven(now: Now, failed: number): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');
    assert(failed <= LANTERNS, 'the index of the failed lantern is out of range');

    const { aspect, clock, time } = now;
    const [first, far] = aspect > 1 ? [-292, 88] : [-116, 58];

    return KINDS.map((kind, index) => {
        const light = flare(index === failed ? 'red' : 'warm', clock - BEGINS - index * GAP);

        return hang_on(HIGH_ROPE, { ...light, kind, x: first + index * far }, time);
    });
}

function open_up(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const [x, , z] = GATE;
    const share = smooth(OPENS_AT, OPENS_AT + OPENS, clock);
    const gold = share * (0.96 + 0.04 * Math.sin(time * 1.3));

    return [
        { sprites: [bar('grating', share)] },
        ...hang_seven(now, LANTERNS),
        act(perform(RUNNER, clock)),
        {
            halos: [
                { place: [x, 92, z - 12], power: 0.34 * gold, size: 150, tint: GOLD },
                { place: [x, 60, z - 10], power: 0.30 * gold, size: 90, tint: GOLD },
            ],

            lamps: gold > 0 ? [{
                place: [x, 96, z - 70],
                reach: 980,
                tint: [GOLD[0] * gold, GOLD[1] * gold, GOLD[2] * gold],
            }] : [],
        },
    ];
}

function stand_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-256, 0, 0], [-106, 0, -40]),
        ), time),
        act({
            clock: time + 3,
            ...MOVES.look_around,
            place: choose_place(now, [-152, 0, 46], [-84, 0, 78]),
            sheet: 'mamas',
        }),
        { ...light_gate(), motes: [SNOW] },
    ];
}

function stay_shut(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');
    assert(at(KINDS, FAILED).length > 0, 'the kind of the failed lantern is empty');

    return [
        { sprites: [bar('grating', 0)] },
        ...hang_seven(now, FAILED),
        act({
            clock: now.time,
            ...MOVES.look_up,
            place: [GATE[0] - 60, 0, -60],
            sheet: 'ellie',
        }),
    ];
}
