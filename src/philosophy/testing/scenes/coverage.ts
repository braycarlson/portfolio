import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { cut_route } from '../cast/paths';
import { follow, tread } from '../cast/prints';
import { direct } from '../engine/direct';
import type { Sprite } from '../engine/moment';
import { NIGHT } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { SNOW } from '../sets/peaks';
import { FLAMES, LANE, PATCH, SNOWFIELD, WALKS } from '../sets/snowfield';

const CORNERS = 48;
const DEEP = 8;
const EDGE = PATCH.place[0] - PATCH.wide - 44;
const FLAME_TINT: Vector = Object.freeze([1.30, 0.84, 0.42] as const);
const FROM = -500;
const HIDES: Vector = Object.freeze([PATCH.place[0] + 14, 0, PATCH.place[1] - 14] as const);
const OUT = PATCH.place[0] + PATCH.wide - 4;
const PITCH = 0.36;
const RING_SECONDS = 2.2;
const RING_TINT: Vector = Object.freeze([1.0, 0.72, 0.30] as const);
const STAYS = 60;
const WALKS_ON = 5.2;

const COMES: readonly Pair[] = Object.freeze([[FROM, 66], [EDGE - 120, 24], [EDGE, DEEP]]);

const FIRST = write_script('mamas', at(COMES, 0), [
    { film: 'trot', to: at(COMES, 1) },
    { film: 'trot', to: at(COMES, 2) },
    MOVES.settle,
    { ...MOVES.sit, seconds: STAYS },
]);

const SECOND = write_script('mamas', [EDGE, DEEP], [
    { ...MOVES.sit, seconds: 0.7 },
    MOVES.rise,
    { film: 'walk', to: [OUT, DEEP] },
    { ...MOVES.stand, seconds: 1.4 },
    MOVES.lie_down,
    { ...MOVES.nap, seconds: STAYS },
]);

const RING: readonly Pair[] = Object.freeze(Array.from({ length: CORNERS + 1 }, (_, index) => {
    const angle = index / CORNERS * Math.PI * 2 + Math.PI;
    const [x, z] = PATCH.place;

    return [x + Math.cos(angle) * PATCH.wide, z + Math.sin(angle) * PATCH.deep] as const;
}));

const TRODDEN: readonly Sprite[] = Object.freeze(WALKS.flatMap((walk) => tread(walk)));

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'point', holds: 2.8, since: at(FIRST.starts, 3) + 0.6 }], [
        { look: 'low', since: 1.2 },
        { look: 'calm', since: at(FIRST.starts, 3) },
    ]),
    plan_gestures([{ film: 'think', holds: 4, since: at(SECOND.starts, 3) }], [
        { look: 'low', since: 1 },
    ]),
]);

export const SCENE = direct({
    always: look_on,
    area: 'mountains',
    camera: { focus: [0, 0, -10], pitch: PITCH, tall: 480 },
    camera_narrow: { focus: [58, 0, -10], pitch: PITCH, tall: 920 },
    lane: LANE,
    mood: NIGHT,
    set: SNOWFIELD,
    steps: [
        { lasts: at(FIRST.starts, 3) + RING_SECONDS + 5, show: leave_out, still: 9 },
        {
            camera_narrow: { focus: [72, 0, -10], pitch: PITCH, tall: 960 },
            lasts: at(SECOND.starts, 3) + 9.6,
            show: pass_by,
            still: 9,
        },
    ],
});

function leave_out(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const drawn = clock - at(FIRST.starts, 3);
    const peeks = smooth(0, 0.5, drawn - 1.4);

    return [
        { sprites: follow(FIRST, clock) },
        ring(drawn),
        crawl({ place: [HIDES[0] + peeks * 26, 0, HIDES[2]], shell: 'teal', way: peeks * 26 }),
        act(perform(FIRST, clock)),
    ];
}

function look_on(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        {
            halos: FLAMES.map((place) => ({ place, power: 0.5, size: 46, tint: FLAME_TINT })),

            lamps: FLAMES.map(([x, y, z]) => ({
                place: [x, y, z + 30] as const,
                reach: 420,
                tint: FLAME_TINT,
            })),

            motes: [SNOW],
            sprites: TRODDEN,
        },
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-256, 0, -46], [-104, 0, -112]),
        ), time),
        act({
            clock: time + 2,
            ...MOVES.look_around,
            place: choose_place(now, [-168, 0, 0], [-64, 0, 92]),
            sheet: 'ellie',
        }),
    ];
}

function pass_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock } = now;
    const way = Math.max(clock - at(SECOND.starts, 3) - 1.5, 0) * 46;

    return [
        { sprites: [...follow(FIRST, STAYS), ...follow(SECOND, clock)] },
        crawl({
            place: [HIDES[0] + 26 + way, 0, mix(HIDES[2], -84, smooth(0, WALKS_ON, way / 46))],
            shell: 'teal',
            way,
        }),
        act(perform(SECOND, clock)),
    ];
}

function ring(since: number): Part {
    assert(Number.isFinite(since), 'the time since the start of the ring is not finite');

    if (since < 0.05) return {};

    return {
        trails: [{
            points: cut_route(RING, since / RING_SECONDS),
            power: 0.85,
            tint: RING_TINT,
            wide: 7,
        }],
    };
}
