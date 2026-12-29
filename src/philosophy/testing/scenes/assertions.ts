import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { find_string, stand_gate } from '../cast/gates';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT, WARM, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry } from '../cast/party';
import { find_spot } from '../cast/paths';
import { direct } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, type Script, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { FIREFLIES, open_view, plant_woods } from '../sets/woods';

const BORN = 0.7;
const BRAKES = 18;
const CLEAR = 4000;
const HEAD = 17;
const HIT = 2.7;
const LONG_AGO = 60;
const RING_POINTS = 40;
const RING_SECONDS = 1.1;
const RING_WIDE = 78;
const RUN = 150;
const VIEW: Pair = Object.freeze([-230, 300] as const);

const LAYOUTS: readonly Layout[] = Object.freeze([
    {
        angela: [-292, 0, -36],
        ellie: [-232, 0, 4],
        gates: [-78, 52, 182, 312],
        goal: 246,
        mamas: [-166, 0, 24],
    },
    {
        angela: [-174, 0, -62],
        ellie: [-134, 0, 34],
        gates: [10, 98, 186],
        goal: 142,
        mamas: [-74, 0, 8],
    },
]);

const CHASES: readonly Script[] = Object.freeze(LAYOUTS.map(({ goal, mamas }) => (
    write_script('mamas', [mamas[0], mamas[2]], [
        { film: 'stand', seconds: HIT },
        { ...MOVES.hurry, to: [goal, mamas[2]] },
        MOVES.settle,
        { ...MOVES.look_up, seconds: LONG_AGO },
    ])
)));

const FRIGHTS: readonly Script[] = Object.freeze(LAYOUTS.map(({ mamas }) => (
    write_script('mamas', [mamas[0], mamas[2]], [
        { film: 'stand', seconds: HIT + 0.12 },
        MOVES.notice,
        { ...MOVES.alarm, seconds: LONG_AGO },
    ])
)));

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'startle', holds: 2.4, since: HIT + 0.2 }], [
        { look: 'low', since: BORN },
        { look: 'worry', since: HIT },
    ]),
    plan_gestures([{ film: 'point', holds: 1.4, since: HIT - 0.4 }], [
        { look: 'low', since: BORN },
        { look: 'worry', since: HIT + 0.2 },
    ]),
    plan_gestures([], [
        { look: 'glad', since: 0.8 },
        { look: 'calm', since: 4.2 },
    ]),
]);

interface Layout {
    readonly angela: Vector;
    readonly ellie: Vector;
    readonly gates: readonly number[];
    readonly goal: number;
    readonly mamas: Vector;
}

export const SCENE = direct({
    always: attend,
    area: 'forest',
    camera: { focus: [0, 0, 0], tall: 450, wide: 680 },
    camera_narrow: { focus: [0, 0, 0], tall: 950 },
    mood: DUSK,
    set: open_view(plant_woods(71, CLEAR), VIEW),
    steps: [
        { lasts: 9, show: ring_bells, still: 3.1 },
        { lasts: 9, show: run_on, still: 4.4 },
        { show: rest, still: 2 },
    ],
});

function attend(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        { motes: [FIREFLIES] },
        carry(gesture(at(GESTURES, now.step), now, find_layout(now).angela), time),
    ];
}

function come(gates: readonly number[], stop: number): Pair[] {
    assert(gates.length > 1, 'there are fewer than 2 gates');
    assert(stop > at(gates, 0), 'the end of the route is not to the right of the first gate');

    const [from, to] = [at(gates, 0), at(gates, 1)];
    const x = from + (to - from) * 0.24;

    return [[x, -228], [x - 3, -140], [x + 4, -52], [stop, 0]];
}

function find_layout({ aspect }: Now): Layout {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(LAYOUTS.length === 2, 'the scene does not have 2 layouts');

    return at(LAYOUTS, aspect > 1 ? 0 : 1);
}

function rest(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;
    const { ellie, gates, mamas } = find_layout(now);

    return [
        act({ clock: time, ...MOVES.nap, place: mamas, sheet: 'mamas' }),
        act({ clock: time, ...MOVES.loaf, place: ellie, sheet: 'ellie' }),
        ...gates.map((x) => stand_gate({ light: flare('warm', 9), string: 'on', x }, time)),
    ];
}

function ring(place: Pair, since: number): Part {
    assert(place.every(Number.isFinite), 'the center of the ring is not finite');
    assert(Number.isFinite(since), 'the time since the bells rang is not finite');

    if (since < 0) return {};
    if (since > RING_SECONDS) return {};

    const share = since / RING_SECONDS;
    const wide = 8 + RING_WIDE * (1 - (1 - share) * (1 - share));

    const points = Array.from({ length: RING_POINTS + 1 }, (_, index): Pair => {
        const angle = index / RING_POINTS * 2 * Math.PI;

        return [place[0] + Math.cos(angle) * wide, place[1] + Math.sin(angle) * wide];
    });

    return { trails: [{ points, power: 0.8 * (1 - share), tint: WARM, wide: 6 }] };
}

function ring_bells(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { ellie, gates } = find_layout(now);
    const [stop, deep] = find_string(at(gates, 1));
    const since = clock - HIT;
    const share = clamp((clock - BORN) / (HIT - BORN), 0, 1);
    const [x, z] = find_spot(come(gates, stop - HEAD), share);
    const back = BRAKES * smooth(0, 0.18, since);

    return [
        act(perform(at(FRIGHTS, now.aspect > 1 ? 0 : 1), clock)),
        act({ clock: time, ...MOVES.sit, place: ellie, sheet: 'ellie' }),
        crawl({
            lit: smooth(BORN, BORN + 0.4, clock),
            place: [x - back, 0, z],
            shell: 'teal',
            way: share * RUN,
            ...since > 0 ? { pose: 'startled' as const } : {},
        }),
        ring([stop, deep], since),
        ...gates.map((gate, index) => stand_gate({
            light: index === 1 && since > 0 ? flare('red', since) : flare('warm', 9),
            rung: index === 1 ? since : -1,
            string: 'on',
            x: gate,
        }, time)),
    ];
}

function run_on(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { ellie, gates } = find_layout(now);
    const [middle] = find_string(at(gates, 1));
    const share = clamp((clock - BORN) / (HIT - BORN), 0, 1);
    const [x, z] = find_spot(come(gates, middle), share);
    const far = Math.max(clock - HIT, 0) * RUN;
    const last = gates.length - 1;

    const lights = gates.map((gate, index): Light => {
        const passed = clock - HIT - (gate - middle) / RUN;
        if (index === 0) return flare('warm', 9);
        if (passed < 0) return flare('warm', 9);
        if (index === last) return flare('red', passed);

        const left = 1 - smooth(0, 0.3, passed);

        return left > 0 ? { color: 'warm', share: left } : OUT;
    });

    return [
        act(perform(at(CHASES, now.aspect > 1 ? 0 : 1), clock)),
        act({ clock: time, ...MOVES.sit, place: ellie, sheet: 'ellie' }),
        crawl({
            lit: smooth(BORN, BORN + 0.4, clock),
            place: [x + far, 0, z],
            shell: 'teal',
            way: share * RUN + far,
        }),
        ...gates.map((gate, index) => (
            stand_gate({ light: at(lights, index), string: 'off', x: gate }, time)
        )),
    ];
}
