import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { at } from '@/philosophy/engine/vector';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, LEANS, OUT, type Kind, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { blow, find_lean, rain } from '../cast/weather';
import { direct } from '../engine/direct';
import type { Mood } from '../engine/moment';
import { mix_moods, MORNING, STORM } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { BAY, breathe, HARBOR, ROPE, sail } from '../sets/harbor';

const CLEARS = 3.2;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'wide', 'drop', 'round', 'oval']);
const LANTERNS: readonly number[] = Object.freeze([-300, -176, -58, 70, 190, 310]);
const LOST: readonly number[] = Object.freeze([9.2, 5.0, 8.1, 3.4, 6.7, 1.8]);
const LULL = 1.1;
const RETURNS = 1.6;
const RETURN_GAP = 0.55;

const CALMED = write_script('ellie', [0, 0], [
    MOVES.calm,
    MOVES.settle,
    { ...MOVES.wash, seconds: 60 },
]);

const SEATED = write_script('mamas', [0, 0], [
    MOVES.ease,
    MOVES.settle,
    { ...MOVES.look_up, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'raise', holds: 2.8, since: Math.max(...LOST) + 0.3 }], [
        { look: 'worry', since: Math.min(...LOST) },
        { look: 'calm', since: Math.max(...LOST) + 0.6 },
    ]),
    plan_gestures([
        { film: 'cheer', holds: 1.24, since: RETURNS + LANTERNS.length * RETURN_GAP + 0.4 },
    ], [
        { look: 'glad', since: RETURNS + 0.4 },
        { look: 'calm', since: RETURNS + LANTERNS.length * RETURN_GAP + 5 },
    ]),
]);

export const SCENE = direct({
    area: 'town',
    camera: { focus: [0, 0, 0], tall: 500 },
    camera_narrow: { focus: [6, 0, 0], tall: 900 },
    mood: STORM,
    set: HARBOR,
    steps: [
        { lasts: 13, show: blow_out, still: 10.8 },
        { mood: clear_up, show: come_back, still: 7 },
    ],
    water: BAY,
});

function blow_out(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return [
        sail(time),
        blow(time),
        rain(1),
        carry(gesture(at(GESTURES, now.step), now, [0, 0, 0]), time),
        act({
            clock: time,
            ...MOVES.alarm,
            place: choose_place(now, [-122, 0, 24], [-78, 0, 24]),
            sheet: 'ellie',
        }),
        act({
            clock: time + 1.9,
            ...MOVES.alarm,
            place: [116, 0, -8],
            sheet: 'mamas',
        }),
        ...LANTERNS.map((x, index) => {
            const gust = at(LOST, index);
            const light: Light = clock < gust ? { color: 'warm', share: 1 } : OUT;

            return hang_on(ROPE, {
                ...light,
                kind: at(KINDS, index),
                lean: find_lean(clock, x, LOST),
                x,
            }, time);
        }),
    ];
}

function clear_up({ clock }: Now): Mood {
    assert(clock >= 0, 'the step time is negative');

    return mix_moods(STORM, MORNING, smooth(0, CLEARS, clock));
}

function come_back(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const calmed = perform(CALMED, clock);
    const seated = perform(SEATED, clock);

    return [
        breathe(time),
        blow(time, clock),
        rain(1 - smooth(0, LULL, clock)),
        carry(gesture(at(GESTURES, now.step), now, [0, 0, 0]), time),
        act({ ...calmed, place: choose_place(now, [-122, 0, 24], [-78, 0, 24]) }),
        act({ ...seated, place: [116, 0, -8] }),
        ...LANTERNS.map((x, index) => {
            const calm = Math.exp(-clock * 0.55) * LEANS * 0.6;
            const lean = Math.sin(clock * 3.1 - index * 0.4) * calm;

            return hang_on(ROPE, {
                ...flare('warm', clock - RETURNS - index * RETURN_GAP),
                kind: at(KINDS, index),
                lean: Math.round(clamp(lean, 0, LEANS)),
                x,
            }, time);
        }),
    ];
}
