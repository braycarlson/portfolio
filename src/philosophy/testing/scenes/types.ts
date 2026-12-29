import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl, steer, type Shell } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place, give_room, type Places } from '../cast/party';
import type { Post } from '../cast/paths';
import { direct } from '../engine/direct';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { SNOW } from '../sets/peaks';
import { bar, GATE, light_gate, SUMMIT } from '../sets/summit';

const AWAY = 2.6;
const BEHIND = 170;
const BUMPS = 1.1;
const COMES = 3.2;
const FROM: Pair = Object.freeze([-330, 40] as const);
const GAPS: readonly number[] = Object.freeze([-36, 0, 36]);
const RISES = 1.5;
const SEAT: Pair = Object.freeze([-14, 18] as const);
const SPEED = 92;
const TURNS_BACK = COMES + BUMPS;

const FIRST: readonly Caller[] = Object.freeze([
    { comes: 0, gap: 0, shell: 'teal' },
    { comes: 1.9, gap: 2, shell: 'plum' },
    { comes: 3.9, gap: 1, shell: 'mite' },
    { comes: 5.8, gap: 0, shell: 'plum' },
]);

const LATER: readonly Caller[] = Object.freeze([
    { comes: 1.2, gap: 1, shell: 'mite' },
    { comes: 3.0, gap: 0, shell: 'teal' },
    { comes: 4.9, gap: 2, shell: 'mite' },
    { comes: 6.7, gap: 1, shell: 'plum' },
]);

const WATCHER = write_script('ellie', SEAT, [
    { ...MOVES.sit, seconds: at(FIRST, 2).comes + COMES - 0.4 },
    { ...MOVES.look_down, seconds: 2.4 },
    MOVES.look_around,
]);

const SLEEPER = write_script('ellie', SEAT, [
    { ...MOVES.sit, seconds: 1.6 },
    MOVES.rise,
    MOVES.lie_down,
    MOVES.drowse,
    { ...MOVES.asleep, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'think', holds: 2.6, since: at(FIRST, 3).comes + COMES }], [
        { look: 'low', since: 1.6 },
        { look: 'calm', since: 4.6 },
        { look: 'awe', since: at(FIRST, 2).comes + COMES },
        { look: 'worry', since: at(FIRST, 2).comes + COMES + 1.2 },
    ]),
    plan_gestures([], [
        { look: 'glad', since: RISES + 0.6 },
        { look: 'calm', since: RISES + 3.8 },
    ]),
]);

interface Call {
    readonly clock: number;
    readonly posts: readonly Post[];
    readonly slips: boolean;
}

interface Caller {
    readonly comes: number;
    readonly gap: number;
    readonly shell: Shell;
}

export const SCENE = direct({
    always: stand_by,
    area: 'mountains',
    camera: { focus: [-20, 0, 0], tall: 470 },
    camera_narrow: { focus: [58, 0, 0], tall: 930 },
    mood: NIGHT,
    set: SUMMIT,
    sharp: -155,
    steps: [
        { lasts: at(FIRST, 3).comes + TURNS_BACK + AWAY, show: hold_back, still: 5.6 },
        { lasts: at(LATER, 3).comes + TURNS_BACK + AWAY + 2, show: hold_all, still: 9.3 },
    ],
});

function call({ comes, gap, shell }: Caller, { clock, posts, slips }: Call): Part {
    assert(comes >= 0, 'the start time of the beetle is negative');
    assert(gap < GAPS.length, 'the gap index is out of range');
    assert(shell.length > 0, 'the shell name is empty');
    assert(clock >= 0, 'the step time is negative');
    assert(posts.length > 0, 'the list of posts is empty');
    assert(!slips || shell === 'mite', 'the beetle that slips through the bars is not a mite');

    const since = clock - comes;

    if (since < 0) return {};

    const [gate_x, , gate_z] = GATE;
    const goal: Pair = [gate_x + at(GAPS, gap), gate_z + 5];
    const near = clamp(since / COMES, 0, 1);

    if (slips) {
        const past = Math.max(since - COMES, 0) * SPEED * 0.6;

        if (past > BEHIND) return {};

        return crawl(steer({
            lit: 1 - past / BEHIND * 0.7,
            place: [mix(FROM[0], goal[0], near) + past, 0, mix(FROM[1], goal[1], near) - past / 2],
            shell,
            way: since * SPEED,
        }, posts));
    }

    const waits = clamp((since - COMES) / BUMPS, 0, 1);
    const back = clamp((since - TURNS_BACK) / AWAY, 0, 1);
    const bump = Math.abs(Math.sin(waits * Math.PI * 3)) * 7;

    if (back >= 1) return {};

    const place: Vector = [
        mix(mix(FROM[0], goal[0], near) - bump, FROM[0], back),
        0,
        mix(mix(FROM[1], goal[1], near) + bump * 0.6, FROM[1] + 60, back),
    ];

    return crawl(steer({ flip: back > 0, place, shell, way: since * SPEED }, posts));
}

function find_places(now: Now): Places {
    assert(now.aspect > 0, 'the aspect ratio is not positive');
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return {
        angela: choose_place(now, [-262, 0, 0], [-106, 0, -40]),
        ellie: [SEAT[0], 0, SEAT[1]],
        mamas: choose_place(now, [-138, 0, 52], [-86, 0, 76]),
    };
}

function hold_all(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const posts = give_room(find_places(now));

    return [
        { sprites: [bar('bars-more', 1 - smooth(0.4, 0.4 + RISES, clock), 2), bar('bars', 0)] },
        ...LATER.map((caller) => call(caller, { clock, posts, slips: false })),
        act(perform(SLEEPER, clock)),
    ];
}

function hold_back(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const posts = give_room(find_places(now));

    return [
        { sprites: [bar('bars', 0)] },
        ...FIRST.map((caller) => call(caller, { clock, posts, slips: caller.shell === 'mite' })),
        act(perform(WATCHER, clock)),
    ];
}

function stand_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;
    const { angela, mamas } = find_places(now);

    return [
        { ...light_gate(), motes: [SNOW] },
        carry(gesture(at(GESTURES, now.step), now, angela), time),
        act({ clock: time, ...MOVES.loaf, place: mamas, sheet: 'mamas' }),
    ];
}
