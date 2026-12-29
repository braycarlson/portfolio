import { assert } from '@/assert';
import { clamp, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry } from '../cast/party';
import { even_out, find_spot, measure } from '../cast/paths';
import { stand_post } from '../cast/posts';
import { wind_up } from '../cast/toys';
import { direct } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script, type Script } from '../engine/script';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { TABLE, WORKSHOP } from '../sets/workshop';
import { FIREFLIES } from '../sets/woods';

const BEAT = 2.4;
const BEATS = 4;
const FOREVER = 60;
const LAP = 6.4;
const LAPS = 2;
const LOOP_POINTS = 96;
const NUDGE = 0.004;
const PAUSE = 0.6;
const RAIL = 36;
const RUN = 100;
const SEAT_Z = 26;
const SOON = 0.9;
const TWINS: Pair = Object.freeze([60, -22] as const);

const LAYOUTS: readonly Layout[] = Object.freeze([
    {
        angela: [-268, 0, -44],
        ellie: -92,
        loop: [84, 50],
        mamas: [-188, 0, 4],
        posts: [4, 196],
        round: [150, 40],
        way: [-34, 246],
    },
    {
        angela: [-176, 0, -64],
        ellie: -66,
        loop: [66, 58],
        mamas: [-128, 0, 38],
        posts: [4, 184],
        round: [116, 40],
        way: [-14, 204],
    },
]);

const LOOPS: readonly (readonly Pair[])[] = Object.freeze(LAYOUTS.map(({ loop, round }) => {
    const points = Array.from({ length: LOOP_POINTS + 1 }, (_, index): Pair => {
        const angle = index / LOOP_POINTS * 2 * Math.PI;

        return [loop[0] - Math.cos(angle) * round[0], loop[1] + Math.sin(angle) * round[1]];
    });

    return even_out(points, points.length);
}));

const FOLLOWS: readonly Script[] = Object.freeze(LAYOUTS.map(({ ellie, loop }) => (
    write_script('ellie', [ellie, SEAT_Z], [
        MOVES.rise,
        { film: 'trot', to: loop },
        MOVES.settle,
        { ...MOVES.sit, seconds: 0.8 },
        MOVES.tilt,
        { ...MOVES.sit, seconds: 1.4 },
        MOVES.look_out,
        { ...MOVES.sit, seconds: FOREVER },
    ])
)));

const MEETS: readonly Script[] = Object.freeze(LAYOUTS.map(({ ellie, way: [from, to] }) => (
    write_script('ellie', [ellie, SEAT_Z], [
        { ...MOVES.look_down, seconds: SOON + 1 },
        { ...MOVES.sit, seconds: (to - from) / RUN * 2 - 2 + PAUSE },
        { ...MOVES.look_down, seconds: FOREVER },
    ])
)));

const WATCHES: readonly Script[] = Object.freeze(LAYOUTS.map(({ ellie }) => (
    write_script('ellie', [ellie, SEAT_Z], [
        { ...MOVES.look_up, seconds: 3.4 },
        MOVES.tilt,
        { ...MOVES.look_up, seconds: FOREVER },
    ])
)));

interface Layout {
    readonly angela: Vector;
    readonly ellie: number;
    readonly loop: Pair;
    readonly mamas: Vector;
    readonly posts: Pair;
    readonly round: Pair;
    readonly way: Pair;
}

const LOOKS: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 0.9 },
        { look: 'glad', since: BEAT * 2 },
        { look: 'calm', since: BEAT * 3.2 },
    ]),
    plan_gestures([], [
        { look: 'low', since: 1.2 },
        { look: 'glad', since: LAP + 0.4 },
        { look: 'calm', since: LAP + 3.4 },
    ]),
    plan_gestures([], [
        { look: 'laugh', since: 1.4 },
        { look: 'calm', since: 4.6 },
    ]),
]);

export const SCENE = direct({
    always: attend,
    area: 'forest',
    camera: { focus: [0, 0, 0], tall: 450 },
    camera_narrow: { focus: [0, 0, 0], tall: 950 },
    mood: DUSK,
    set: WORKSHOP,
    steps: [
        { lasts: BEATS * BEAT, show: slide, still: 0.9 },
        { lasts: LAPS * LAP, show: run_alone, still: 8 },
        { lasts: 7.8, show: run_together, still: 2.2 },
    ],
});

function attend(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;
    const { angela, mamas } = at(LAYOUTS, choose(now));

    return [
        { motes: [FIREFLIES] },
        carry(gesture(at(LOOKS, now.step), now, angela), time),
        act({ clock: time + 2, ...MOVES.look_around, place: mamas, sheet: 'mamas' }),
    ];
}

function choose({ aspect }: Now): number {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(LAYOUTS.length === 2, 'the scene does not have 2 layouts');

    return aspect > 1 ? 0 : 1;
}

function lay_down(x: number): Part {
    assert(Number.isFinite(x), 'the offset of the cardboard is not finite');
    assert(TABLE[1] > 0, 'the height of the table is not positive');

    return {
        sprites: [{
            cast: 0,
            frame: find_thing('props', 'cardboard'),
            place: [TABLE[0] + x, TABLE[1], TABLE[2]],
            sheet: 'props',
        }],
    };
}

function light_posts(now: Now, lights: readonly Light[]): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { posts } = at(LAYOUTS, choose(now));
    assert(lights.length <= posts.length, 'there are more lights than posts');

    const first = posts.length - lights.length;

    return lights.map((light, index) => (
        stand_post([at(posts, first + index), 0, -62], light, now.time)
    ));
}

function run_alone(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const loop = at(LOOPS, choose(now));
    const share = clock / LAP % 1;
    const [x, z] = find_spot(loop, share);
    const flip = find_spot(loop, share + NUDGE)[0] < x;

    return [
        lay_down(0),
        act(perform(at(FOLLOWS, choose(now)), clock)),
        wind_up({ flip, place: [x, 0, z], way: clock / LAP * measure(loop) }),
        ...light_posts(now, [flare('warm', 9)]),
    ];
}

function run_together(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const { posts, way: [from, to] } = at(LAYOUTS, choose(now));
    const long = to - from;
    const there = clamp((clock - SOON) * RUN, 0, long);
    const back = clamp((clock - SOON - PAUSE) * RUN - long, 0, long);
    const flip = back > 0;
    const seconds = posts.map((post) => (post - from) / RUN + SOON);
    const way = there + back;
    const x = from + there - back;

    return [
        lay_down(0),
        act(perform(at(MEETS, choose(now)), clock)),
        crawl({ flip, place: [x, 0, TWINS[0]], shell: 'teal', way }),
        wind_up({ flip, place: [x, 0, TWINS[1]], way }),
        ...light_posts(now, seconds.map((start) => (
            clock < start ? OUT : flare('warm', clock - start)
        ))),
    ];
}

function slide(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const beat = Math.floor(clock / BEAT);
    const share = smooth(0.12, 0.88, clock / BEAT - beat);
    const since = clock - (Math.floor((beat - 1) / 2) * 2 + 1.88) * BEAT;

    return [
        lay_down((beat % 2 === 0 ? 2 * share - 1 : 1 - 2 * share) * RAIL),
        act(perform(at(WATCHES, choose(now)), clock)),
        ...light_posts(now, [{
            color: 'warm',
            share: 1 + 0.6 * Math.exp(-3 * Math.max(since, 0)),
        }]),
    ];
}
