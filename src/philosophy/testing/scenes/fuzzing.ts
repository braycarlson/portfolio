import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { add, at, type Vector } from '@/philosophy/engine/vector';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { fly } from '../cast/scraps';
import { count_seconds, find_span } from '../engine/actors';
import { direct } from '../engine/direct';
import { GLOW } from '../engine/moods';
import type { Part } from '../engine/parts';
import { find_film } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { glimmer, LAKE } from '../sets/caves';
import { CRAG, light_windows, SLOT, WINDOWS } from '../sets/crag';

const BROKEN = WINDOWS.length - 4;
const CRASH = 1.8;
const DARK_STEP = 0.07;
const FLIGHT_SECONDS = 1.05;
const FOUND: readonly number[] = Object.freeze([9, 20]);
const HANDFUL = 5;
const HANDFUL_GAP = 0.05;
const HANDFULS = 7;
const HANDS: Vector = Object.freeze([130, 185, 9] as const);
const HIGH = 64;
const HIGHER = 58;
const KEPT = 2;
const STANDS: readonly [Vector, Vector] = Object.freeze([[-232, 0, 0], [-52, 0, -36]]);
const THROW = find_film('angela', 'throw');
const THROW_LEAVES = count_seconds(THROW, find_span(THROW, 'swing'));
const THROW_RESTS = at(THROW.seconds, 0);
const THROW_SECONDS = count_seconds(THROW, find_span(THROW));
const THROWS = Math.ceil(WINDOWS.length / KEPT);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'throw', holds: HANDFULS * THROW_SECONDS + THROW_RESTS, since: 0 }], [
        { look: 'glad', since: HANDFULS * THROW_SECONDS + 0.4 },
    ]),
    plan_gestures([{ film: 'throw', holds: THROWS * THROW_SECONDS + THROW_RESTS, since: 0 }], [
        { look: 'low', since: 1.2 },
        { look: 'glad', since: THROWS * THROW_SECONDS + 0.4 },
        { look: 'calm', since: THROWS * THROW_SECONDS + 3 },
    ]),
    plan_gestures([
        {
            film: 'throw',
            holds: THROW_SECONDS + THROW_RESTS,
            since: CRASH - FLIGHT_SECONDS - THROW_LEAVES,
        },
        { film: 'startle', holds: 3, since: CRASH + 0.2 },
    ], [
        { look: 'worry', since: CRASH },
    ]),
]);

export const SCENE = direct({
    always: watch_wall,
    area: 'caves',
    camera: { focus: [-6, 0, 0], tall: 460, wide: 720 },
    camera_narrow: { focus: [90, 0, 0], tall: 990 },
    mood: GLOW,
    set: CRAG,
    steps: [
        { lasts: HANDFULS * THROW_SECONDS + 1.6, show: push_junk, still: 6.35 * THROW_SECONDS },
        { lasts: THROWS * THROW_SECONDS + 5, show: light_more, still: 8.45 * THROW_SECONDS },
        { lasts: 9, show: crash, still: 4 },
    ],
    water: LAKE,
});

function crash(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;

    const shares = WINDOWS.map((_, index) => {
        if (index === BROKEN) return clock < CRASH ? 1 : 1.2 + 0.25 * Math.sin(clock * 5);

        const gone = CRASH + 0.35 + index * DARK_STEP;

        return 1 - smooth(gone, gone + 0.12, clock);
    });

    return [
        light_windows(shares, clock < CRASH ? -1 : BROKEN),
        send(now, clock - CRASH + FLIGHT_SECONDS, 3),
    ];
}

function find_flight(later: number): number {
    assert(later >= 0, 'the index of the scrap in its throw is negative');
    assert(later < KEPT, 'the index of the scrap in its throw is out of range');

    return FLIGHT_SECONDS + later * THROW_SECONDS / KEPT;
}

function find_leaving(index: number): number {
    assert(index >= 0, 'the scrap index is negative');
    assert(Number.isInteger(index), 'the scrap index is not an integer');

    const thrown = Math.floor(index / HANDFUL) * THROW_SECONDS;
    const leaves = thrown + THROW_LEAVES + index % HANDFUL * HANDFUL_GAP;
    assert(leaves < thrown + THROW_SECONDS, 'the scrap is not released before the next throw');

    return leaves;
}

function light_more(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;

    return [
        light_windows(WINDOWS.map((_, index) => {
            const thrown = Math.floor(index / KEPT) * THROW_SECONDS + THROW_LEAVES;
            const comes = thrown + find_flight(index % KEPT);

            return smooth(comes, comes + 0.15, clock);
        })),
        ...WINDOWS.map((_, index) => {
            const thrown = Math.floor(index / KEPT) * THROW_SECONDS + THROW_LEAVES;

            return send(now, clock - thrown, index, index % KEPT);
        }),
    ];
}

function push_junk(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const count = HANDFULS * HANDFUL;

    const shares = WINDOWS.map((_, index) => {
        const found = FOUND[index];

        if (found === undefined) return 0;

        const comes = find_leaving(found) + FLIGHT_SECONDS;

        return smooth(comes, comes + 0.15, clock);
    });

    return [
        light_windows(shares),
        ...Array.from({ length: count }, (_, index) => (
            send(now, clock - find_leaving(index), index)
        )),
    ];
}

function send(now: Now, since: number, index: number, later = 0): Part {
    assert(now.time >= now.clock, 'the scene time is less than the step time');
    assert(Number.isFinite(since), 'the time since the throw is not finite');
    assert(index >= 0, 'the scrap index is negative');
    assert(later < KEPT, 'the index of the scrap in its throw is out of range');

    return fly({
        from: add(choose_place(now, ...STANDS), HANDS),
        high: HIGH + index * 11 % 40 + later * HIGHER,
        index,
        seconds: find_flight(later),
        to: SLOT,
    }, since);
}

function watch_wall(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;
    const look = clamp(now.step, 0, 2) === 0 ? MOVES.sit : MOVES.look_up;

    return [
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, ...STANDS),
        ), time),
        act({
            clock: time,
            ...look,
            place: choose_place(now, [-66, 0, 26], [44, 0, 26]),
            sheet: 'ellie',
        }),
        act({
            clock: time + 2,
            ...MOVES.sit,
            place: choose_place(now, [-322, 0, 14], [-76, 0, 22]),
            sheet: 'mamas',
        }),
        glimmer(time),
    ];
}
