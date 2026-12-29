import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import type { Kind } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { burn, CAMP } from '../sets/camp';
import { HIGH_ROPE, SNOW } from '../sets/peaks';

const DARK = 300;
const HIDES = 420;
const KINDS: readonly Kind[] = Object.freeze(['oval', 'round', 'drop', 'wide', 'round', 'oval']);
const LEAVES = 1.2;
const SEAT: Pair = Object.freeze([10, 36] as const);
const SPEED = 74;
const START: Pair = Object.freeze([168, -4] as const);
const WASHES = 5.2;

const AWAKE = write_script('ellie', SEAT, [
    { ...MOVES.sit, seconds: WASHES },
    { ...MOVES.wash, seconds: 60 },
]);

const TIRED = write_script('ellie', SEAT, [
    { ...MOVES.sit, seconds: 1.4 },
    MOVES.rise,
    MOVES.lie_down,
    MOVES.drowse,
    { ...MOVES.asleep, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([
        { film: 'wave', holds: 2.133, since: LEAVES + 0.5 },
        { film: 'sit', holds: 60, since: WASHES },
    ], [
        { look: 'laugh', since: LEAVES + 0.2 },
        { look: 'glad', since: WASHES - 1.2 },
    ]),
    plan_gestures([{ film: 'sit', holds: 60, part: 'rest', since: 0 }]),
]);

export const SCENE = direct({
    always: camp_out,
    area: 'mountains',
    camera: { focus: [0, 0, -10], tall: 470 },
    camera_narrow: { focus: [30, 0, -10], tall: 930 },
    mood: NIGHT,
    set: CAMP,
    steps: [
        { lasts: 15, show: slip_away, still: 3.0 },
        { show: sleep, still: 9 },
    ],
});

function camp_out(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { aspect, time } = now;
    const [first, far] = aspect > 1 ? [-262, 108] : [-140, 68];

    return [
        carry(
            gesture(
                at(GESTURES, now.step),
                now,
                choose_place(now, [-236, 0, -30], [-98, 0, -70]),
            ),
            time,
        ),
        burn(time),
        ...KINDS.map((kind, index) => (
            hang_on(HIGH_ROPE, { color: 'warm', kind, share: 0.9, x: first + index * far }, time)
        )),
        { motes: [SNOW] },
    ];
}

function rest_beside(now: Now, move: 'loaf' | 'nap'): Part {
    assert(now.time >= now.clock, 'the scene time is less than the step time');
    assert(move in MOVES, 'the move does not exist');

    return act({
        clock: now.time,
        ...MOVES[move],
        place: choose_place(now, [-118, 0, 40], [-86, 0, 88]),
        sheet: 'mamas',
    });
}

function sleep(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return [act(perform(TIRED, now.clock)), rest_beside(now, 'nap')];
}

function slip_away(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const way = Math.max(clock - LEAVES, 0) * SPEED;

    const parts = [act(perform(AWAKE, clock)), rest_beside(now, 'loaf')];

    if (way > HIDES) return parts;

    return [
        ...parts,
        crawl({
            lit: 1 - 0.75 * smooth(DARK * 0.5, HIDES, way),
            place: [at(START, 0) + way, 0, at(START, 1) - way * 0.12],
            shell: 'teal',
            way,
        }),
    ];
}
