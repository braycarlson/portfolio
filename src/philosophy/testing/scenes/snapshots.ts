import { assert } from '@/assert';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl, STRIDE } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry } from '../cast/party';
import { find_arrival, flash, hang_print, mark_gap } from '../cast/photographs';
import { stand_post } from '../cast/posts';
import { direct } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, type Script, write_script } from '../engine/script';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { SHELF, STUDIO } from '../sets/studio';
import { FIREFLIES } from '../sets/woods';

const BACK = 15;
const CLICK = 1.2;
const FOREVER = 60;
const LOOKS = 0.5;
const POST_Z = -62;
const SEAT_Z = 26;
const SNEAK = 13;
const SNEAK_Z = -34;

const BOTTLES: readonly (readonly [string, number])[] = Object.freeze([
    ['bottle-green', -32],
    ['bottle-blue', -8],
    ['jar', 16],
]);

const LAYOUTS: readonly Layout[] = Object.freeze([
    {
        angela: [-274, 0, -44],
        ellie: [-192, 0, 6],
        mamas: -92,
        post: 184,
        prints: [216, 154],
        seat: 106,
        thief: 146,
    },
    {
        angela: [-176, 0, -64],
        ellie: [-130, 0, 38],
        mamas: -70,
        post: 150,
        prints: [184, 128],
        seat: 76,
        thief: 112,
    },
]);

const WALKS: readonly Script[] = Object.freeze(LAYOUTS.map(({ mamas, seat }) => (
    write_script('mamas', [mamas, SEAT_Z], [
        { ...MOVES.sit, seconds: CLICK + 1.3 },
        MOVES.rise,
        { film: 'walk', to: [seat, SEAT_Z] },
        MOVES.settle,
        { ...MOVES.look_up, seconds: FOREVER },
    ])
)));

const NOTICES: readonly Script[] = Object.freeze(LAYOUTS.map(({ ellie: [x, , z], prints }) => (
    write_script('ellie', [x, z], [
        { ...MOVES.sit, seconds: CLICK + find_arrival(prints[1]) + LOOKS },
        { ...MOVES.look_up, seconds: FOREVER },
    ])
)));

const GESTURES: readonly (readonly Gestures[])[] = Object.freeze(LAYOUTS.map(({ prints }) => [
    plan_gestures([], [
        { look: 'glad', since: CLICK - 0.7 },
        { look: 'calm', since: CLICK + 1.6 },
        { look: 'low', since: CLICK + 3.4 },
        { look: 'calm', since: CLICK + 5.6 },
    ]),
    plan_gestures([
        { film: 'point', holds: 2.8, since: CLICK + find_arrival(prints[1]) + LOOKS * 2 },
    ], [
        { look: 'glad', since: CLICK - 0.7 },
        { look: 'calm', since: CLICK + 0.6 },
        { look: 'awe', since: CLICK + find_arrival(prints[1]) + LOOKS },
        { look: 'worry', since: CLICK + find_arrival(prints[1]) + LOOKS + 1.2 },
    ]),
]));

interface Layout {
    readonly angela: Vector;
    readonly ellie: Vector;
    readonly mamas: number;
    readonly post: number;
    readonly prints: Pair;
    readonly seat: number;
    readonly thief: number;
}

export const SCENE = direct({
    always: attend,
    area: 'forest',
    camera: { focus: [0, 0, 0], tall: 450, wide: 650 },
    camera_narrow: { focus: [0, 0, 0], tall: 950 },
    mood: DUSK,
    set: STUDIO,
    steps: [
        { lasts: 11.5, show: take_picture, still: 9.2 },
        { lasts: 10, show: compare, still: 5.8 },
    ],
});

function attend(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { aspect, time } = now;
    const gestures = at(GESTURES, aspect > 1 ? 0 : 1);

    return [
        { motes: [FIREFLIES] },
        carry(gesture(at(gestures, now.step), now, find_layout(now).angela), time),
    ];
}

function compare(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { post, prints: [first, second], seat, thief } = find_layout(now);
    const found = CLICK + find_arrival(second) + LOOKS;

    return [
        ...set_out(BOTTLES.length - 1),
        ...sneak_off(thief, clock),
        flash(clock - CLICK),
        hang_print({ print: 'print-three', since: FOREVER, x: first }),
        hang_print({ print: 'print-two', since: clock - CLICK, x: second }),
        mark_gap(second, clock - found),
        stand_post([post, 0, POST_Z], flare('red', clock - found - LOOKS), time),
        act(perform(at(NOTICES, now.aspect > 1 ? 0 : 1), clock)),
        act({ clock: time, ...MOVES.look_up, place: [seat, 0, SEAT_Z], sheet: 'mamas' }),
    ];
}

function find_layout({ aspect }: Now): Layout {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(LAYOUTS.length === 2, 'the scene does not have 2 layouts');

    return at(LAYOUTS, aspect > 1 ? 0 : 1);
}

function set_out(count: number): Part[] {
    assert(count > 0, 'the number of bottles is not positive');
    assert(count <= BOTTLES.length, 'the number of bottles exceeds the length of the list');

    return [{
        sprites: BOTTLES.slice(0, count).map(([name, x]) => ({
            cast: 0,
            frame: find_thing('props', name),
            place: [SHELF[0] + x, SHELF[1], SHELF[2]] as const,
            sheet: 'props' as const,
        })),
    }];
}

function sneak_off(from: number, clock: number): Part[] {
    assert(Number.isFinite(from), 'the start position of the thief is not finite');
    assert(clock >= 0, 'the step time is negative');

    const way = clock * SNEAK;
    const hop = Math.floor(way / STRIDE * 4) % 2;

    return [
        crawl({ place: [from + way, 0, SNEAK_Z], shell: 'teal', way }),
        {
            sprites: [{
                cast: 0,
                frame: find_thing('props', 'jar'),
                place: [from + way - 3, BACK + hop, SNEAK_Z - 1],
                sheet: 'props',
            }],
        },
    ];
}

function take_picture(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { ellie, post, prints: [first] } = find_layout(now);
    const stored = clock - CLICK - find_arrival(first) - LOOKS;

    return [
        ...set_out(BOTTLES.length),
        flash(clock - CLICK),
        hang_print({ print: 'print-three', since: clock - CLICK, x: first }),
        stand_post([post, 0, POST_Z], flare('warm', stored), time),
        act({ clock: time, ...MOVES.wash, place: ellie, sheet: 'ellie' }),
        act(perform(at(WALKS, now.aspect > 1 ? 0 : 1), clock)),
    ];
}
