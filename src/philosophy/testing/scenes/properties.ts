import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl } from '../cast/beetles';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { count_move, MOVES } from '../cast/moves';
import { act, carry, give_room, type Places } from '../cast/party';
import { create_route, cut_route, even_out, find_spot, go_round } from '../cast/paths';
import { direct } from '../engine/direct';
import type { Halo, Trail } from '../engine/moment';
import { GLOW } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, type Script, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { glimmer, LAKE } from '../sets/caves';
import { CAP, FOOT, GLADE } from '../sets/glade';

const BROKEN = 71;
const CAP_TINT: Vector = Object.freeze([0.92, 0.60, 0.40] as const);
const CROSS_SECONDS = 1.1;
const DEEP: Pair = Object.freeze([-190, 132] as const);
const FINE = 160;
const GOLD: Vector = Object.freeze([1.0, 0.74, 0.30] as const);
const HUNDRED = 100;
const LONG_LEAST = 0.13;
const RED: Vector = Object.freeze([1.0, 0.16, 0.12] as const);
const RUN_SECONDS = 4.6;
const SEEDS: readonly number[] = Object.freeze([4, 9, 15]);
const SHRINKS = 5;
const SHRINK_SECONDS = 1.1;
const SPAN: Pair = Object.freeze([-560, 560] as const);
const STAGGER = 0.045;
const STEPS = 26;
const TEAL: Vector = Object.freeze([0.36, 0.80, 0.72] as const);

const HIT: Pair = Object.freeze([FOOT.place[0], CAP[2] - 34] as const);

const PLACES: readonly Places[] = Object.freeze([
    { angela: [-262, 0, 0], ellie: [-164, 0, 40], mamas: [-338, 0, 36] },
    { angela: [-134, 0, -20], ellie: [-36, 0, 44], mamas: [-162, 0, 40] },
]);

const ROUTES = Object.freeze(PLACES.map((places) => SEEDS.map((seed) => {
    const posts = [FOOT, ...give_room(places)];
    const route = create_route({ deep: DEEP, points: 40, seed, span: SPAN }, posts);

    return even_out(route, FINE).map((point) => go_round(point, posts));
})));

const SWARM = Object.freeze(Array.from({ length: HUNDRED }, (_, index) => (
    create_route({ deep: DEEP, points: 17, seed: 100 + index, span: SPAN }, [{
        ...FOOT,
        deep: FOOT.deep + index * 5 % 34,
        wide: FOOT.wide + index * 7 % 80,
    }])
)));

const THROUGH = Object.freeze(create_route({
    deep: DEEP,
    points: STEPS,
    seed: 77,
    span: SPAN,
}, []).map((point): Pair => {
    const near = Math.exp(-(((point[0] - HIT[0]) / 120) ** 2));
    assert(Number.isFinite(near), 'the weight of the hit position is not finite');

    return [point[0], mix(point[1], HIT[1], near)];
}));

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'raise', holds: SEEDS.length * RUN_SECONDS - 2, since: 0.7 }], [
        { look: 'low', since: 1.2 },
        { look: 'calm', since: 3.6 },
        { look: 'low', since: RUN_SECONDS + 1.2 },
        { look: 'calm', since: RUN_SECONDS + 3.6 },
        { look: 'low', since: RUN_SECONDS * 2 + 1.2 },
        { look: 'calm', since: RUN_SECONDS * 2 + 3.6 },
    ]),
    plan_gestures([{ film: 'startle', holds: 3, since: STAGGER * BROKEN + CROSS_SECONDS }], [
        { look: 'low', since: 0.8 },
        { look: 'worry', since: STAGGER * BROKEN + CROSS_SECONDS - 0.2 },
    ]),
    plan_gestures([{ film: 'point', holds: 3, since: (SHRINKS + 1) * SHRINK_SECONDS + 0.4 }], [
        { look: 'low', since: 0.6 },
        { look: 'glad', since: (SHRINKS + 1) * SHRINK_SECONDS + 0.8 },
    ]),
]);

const TILTS = count_move('ellie', MOVES.tilt);

const LOOKS: readonly Script[] = Object.freeze([
    write_script('ellie', [0, 0], [
        ...SEEDS.flatMap(() => [
            { ...MOVES.look_down, seconds: 1.5 },
            { ...MOVES.sit, seconds: RUN_SECONDS - 1.5 - TILTS },
            MOVES.tilt,
        ]),
        MOVES.look_around,
    ]),
    write_script('ellie', [0, 0], [
        { ...MOVES.sit, seconds: 1.4 },
        MOVES.look_out,
        { ...MOVES.sit, seconds: 0.7 },
        MOVES.tilt,
        MOVES.look_around,
    ]),
    write_script('ellie', [0, 0], [
        { ...MOVES.sit, seconds: 0.8 },
        { ...MOVES.look_down, seconds: 5.8 },
        MOVES.tilt,
        MOVES.look_around,
    ]),
]);

export const SCENE = direct({
    always: watch_paths,
    area: 'caves',
    camera: { focus: [-62, 0, 26], pitch: 0.52, tall: 520 },
    camera_narrow: { focus: [0, 0, 0], pitch: 0.52, tall: 940 },
    mood: GLOW,
    set: GLADE,
    steps: [
        { lasts: SEEDS.length * RUN_SECONDS, show: run_one, still: 2.6 },
        { lasts: 11, show: run_hundred, still: 7.5 },
        { lasts: (SHRINKS + 1) * SHRINK_SECONDS + 5, show: shrink, still: 8 },
    ],
    water: LAKE,
});

function choose({ aspect }: Now): number {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(PLACES.length === 2, 'the scene does not have 2 layouts');

    return aspect > 1 ? 0 : 1;
}

function run_hundred(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const hit = BROKEN * STAGGER + CROSS_SECONDS / 2;
    const dim = 1 - 0.80 * smooth(hit, hit + 0.8, now.clock);

    const trails = SWARM.map((route, index): Trail => {
        const broken = index === BROKEN;
        const share = (now.clock - index * STAGGER) / CROSS_SECONDS;
        const points = cut_route(broken ? THROUGH : route, clamp(share, 0, 1));

        return {
            dashed: true,
            points,
            power: broken ? 2.2 : 0.42 * dim,
            tint: broken ? RED : index % 3 === 0 ? TEAL : GOLD,
            wide: broken ? 9 : 6,
        };
    });

    return [{ trails: trails.filter(({ points }) => points.length > 1) }];
}

function run_one(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const round = Math.min(Math.floor(now.clock / RUN_SECONDS), SEEDS.length - 1);
    const share = (now.clock - round * RUN_SECONDS) / (RUN_SECONDS - 0.4);
    const route = at(at(ROUTES, choose(now)), round);
    const [x, z] = find_spot(route, share);
    const way = (x - SPAN[0]) * 1.1;

    return [
        {
            trails: [{
                dashed: true,
                points: cut_route(route, share),
                power: 0.9,
                tint: GOLD,
                wide: 9,
            }],
        },
        crawl({ place: [x, 0, z], shell: 'teal', way }),
    ];
}

function shrink(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const turn = clamp(now.clock / SHRINK_SECONDS - 0.6, 0, SHRINKS);
    const round = Math.floor(turn);
    const stage = round + smooth(0, 0.4, turn - round);
    const long = Math.max(0.64 ** stage * 0.9, LONG_LEAST);
    const steps = Math.max(1, Math.round(STEPS / 2 ** Math.round(stage)));

    const points = THROUGH.map(([x, z]): Pair => [
        HIT[0] + (x - HIT[0]) * long,
        HIT[1] + 24 + (z - HIT[1]) * 0.55 ** stage,
    ]);

    const dots = Array.from({ length: steps + 1 }, (_, index): Halo => {
        const [x, z] = find_spot(points, index / steps);

        return { place: [x, 3, z + 2], power: 0.8, size: 9, tint: RED };
    });

    return [{ halos: dots, trails: [{ dashed: true, points, power: 1.4, tint: RED, wide: 10 }] }];
}

function watch_paths(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { angela, ellie, mamas } = at(PLACES, choose(now));

    return [
        glimmer(time),
        { lamps: [{ place: CAP, reach: 560, tint: CAP_TINT }] },
        carry(gesture(at(GESTURES, now.step), now, angela), time),
        act({ ...perform(at(LOOKS, now.step), clock), place: ellie }),
        act({ clock: time + 2, ...MOVES.look_around, place: mamas, sheet: 'mamas' }),
    ];
}
