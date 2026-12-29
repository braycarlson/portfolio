import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { DECK, raise } from '../cast/drawbridge';
import { hang_on } from '../cast/garlands';
import { find_look, gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, type Kind, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { direct, pan } from '../engine/direct';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, type Script, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { CANAL, LOW, QUAYS } from '../sets/canal';
import { breathe, ROPE } from '../sets/harbor';

const DOWN = 1.5;
const EDGE = -52;
const GAP = 18;
const GLOW = 0.3;
const KINDS: readonly Kind[] = Object.freeze(['oval', 'round', 'wide']);
const LANTERNS: readonly number[] = Object.freeze([-176, 0, 176]);
const LEAVES = 1.9;
const NEAR: Vector = Object.freeze([-238, 0, 92] as const);
const REPAIRS = 1.2;
const REST = 1.1;
const SHORT = 11.6;
const STARTS: readonly Vector[] = Object.freeze([[-256, 0, 0], [-236, 0, 0]] as const);
const STAYS = 60;
const TURN = 5;
const UPRIGHT = 1070;

const WAKER = write_script('mamas', [0, 0], [
    { ...MOVES.sit, seconds: 1.2 },
    MOVES.rise,
    MOVES.stretch,
    MOVES.settle,
    MOVES.look_around,
]);

const CARRIER = write_script('ellie', [-196, 24], [
    { ...MOVES.hold, seconds: 2.6 },
    { ...MOVES.carry, to: [EDGE, 24] },
    { ...MOVES.hold, seconds: STAYS },
]);

const LEADER = write_script('ellie', [EDGE, 24], [
    { ...MOVES.hold, seconds: LEAVES },
    { ...MOVES.carry, to: [314, 24] },
    { ...MOVES.hold, seconds: STAYS },
]);

const FOLLOWERS: readonly Script[] = Object.freeze([
    write_script('mamas', [-330, 40], [
        { film: 'stand', seconds: LEAVES },
        { ...MOVES.follow, to: [188, 40] },
        MOVES.settle,
        { ...MOVES.look_up, seconds: STAYS },
    ]),
    write_script('mamas', [NEAR[0], NEAR[2]], [
        { film: 'stand', seconds: LEAVES },
        { ...MOVES.follow, to: [-156, 40] },
        { ...MOVES.follow, to: [188, 40] },
        MOVES.settle,
        { ...MOVES.look_up, seconds: STAYS },
    ]),
]);

const WALKERS: readonly Script[] = Object.freeze(STARTS.map(([x, , z]) => (
    write_script('angela', [x, z], [
        { film: 'stand', seconds: LEAVES },
        { film: 'walk', to: [256, z] },
        { film: 'stand', seconds: STAYS },
    ])
)));

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'glad', since: DOWN + GLOW + 0.8 },
        { look: 'calm', since: DOWN + GLOW + 3.2 },
        { look: 'glad', since: TURN + DOWN + GLOW + 0.8 },
        { look: 'calm', since: TURN + DOWN + GLOW + 3.2 },
    ]),
    plan_gestures([{ film: 'point', holds: 3, since: DOWN + GLOW + 0.5 }], [
        { look: 'awe', since: DOWN + GLOW + 0.4 },
        { look: 'worry', since: DOWN + GLOW + 1.6 },
    ]),
    plan_gestures([], [
        { look: 'glad', since: REPAIRS + GLOW + 0.2 },
        { look: 'calm', since: 4.4 },
        { look: 'glad', since: SHORT - 3 },
    ]),
]);

export const SCENE = direct({
    area: 'town',
    camera: { focus: [0, 0, 0], tall: 500, wide: 764 },
    camera_narrow: { focus: [-52, 0, 0], tall: UPRIGHT },
    mood: MORNING,
    set: QUAYS,
    steps: [
        { lasts: TURN * 2 + 1.4, show: try_halves, still: 2.4 },
        { show: miss, still: 8 },
        {
            camera_narrow: pan(
                { focus: [-52, 0, 0], tall: UPRIGHT },
                { focus: [146, 0, 0], tall: UPRIGHT },
                [3.1, STAYS],
            ),
            lasts: SHORT,
            show: cross,
            still: 4.6,
        },
    ],
    water: CANAL,
});

function cross(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const low = mix(GAP, 0, smooth(0.3, REPAIRS, clock));
    const near = now.aspect > 1 ? 0 : 1;

    return [
        breathe(time, LOW),
        { sprites: [...raise('left', 0), ...raise('right', 0, low)] },
        act({ ...perform(LEADER, clock), deck: DECK }),
        act({ ...perform(at(FOLLOWERS, near), clock), deck: DECK }),
        carry({
            ...perform(at(WALKERS, near), clock),
            deck: DECK,
            look: find_look(at(GESTURES, now.step).looks, clock),
        }, time),
        ...light_row([
            { color: 'warm', share: 1 },
            flare('warm', clock - REPAIRS - GLOW),
            { color: 'warm', share: 1 },
        ], time),
    ];
}

function find_share(since: number): number {
    assert(Number.isFinite(since), 'the time since the start of the movement is not finite');

    return 1 - smooth(0, DOWN, since) + smooth(DOWN + REST, DOWN * 2 + REST, since);
}

function light_row(lights: readonly Light[], time: number): Part[] {
    assert(lights.length === LANTERNS.length, 'the numbers of lights and lanterns differ');
    assert(time >= 0, 'the time is negative');

    return lights.map((light, index) => (
        hang_on(ROPE, { ...light, kind: at(KINDS, index), x: at(LANTERNS, index) }, time)
    ));
}

function miss(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const share = 1 - smooth(0.3, DOWN + 0.3, clock);

    return [
        ...wait(now),
        { sprites: [...raise('left', share), ...raise('right', share, GAP)] },
        act({ ...perform(CARRIER, clock), deck: DECK }),
        ...light_row([
            { color: 'warm', share: 1 },
            flare('red', clock - DOWN - 0.3 - GLOW),
            { color: 'warm', share: 1 },
        ], time),
    ];
}

function try_halves(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const [left, right] = [clock - 0.6, clock - 0.6 - TURN];

    return [
        ...wait(now),
        { sprites: raise('left', find_share(left)) },
        { sprites: raise('right', find_share(right), GAP) },
        act({ clock: time, ...MOVES.hold, place: [-196, 0, 24], sheet: 'ellie' }),
        ...light_row([
            flare('warm', left - DOWN - GLOW),
            { color: 'grey', share: 0 },
            flare('warm', right - DOWN - GLOW),
        ], time),
    ];
}

function wait(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const acts = now.step === 0 ? perform(WAKER, clock) : { clock: time, ...MOVES.sit };
    const place = choose_place(now, at(STARTS, 0), at(STARTS, 1));

    return [
        breathe(time, LOW),
        carry(gesture(at(GESTURES, now.step), now, place), time),
        act({ ...acts, place: choose_place(now, [-330, 0, 40], NEAR), sheet: 'mamas' }),
    ];
}
