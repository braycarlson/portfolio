import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Pair } from '@/philosophy/engine/vector';
import { crawl, steer } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures } from '../cast/gestures';
import type { Kind } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, give_room, type Places } from '../cast/party';
import { direct } from '../engine/direct';
import type { Mood } from '../engine/moment';
import { GLOW } from '../engine/moods';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import { wrap } from '../engine/wrap';
import { glimmer, LAKE } from '../sets/caves';
import { GROTTO, ROPE } from '../sets/grotto';

const CHANGE_SECONDS = 0.8;
const CROWD = 44;
const CROWD_SECONDS = 15;
const DAY_SECONDS = 3;
const FIELD = 1040;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'wide', 'drop', 'round', 'oval']);
const LANTERNS: readonly number[] = Object.freeze([-300, -176, -58, 70, 190, 330]);
const RUNNERS: readonly number[] = Object.freeze([-78, 58, -34, 72, 44]);
const SHIFT_NARROW = 30;

const DAYS: readonly Day[] = Object.freeze([
    { beetles: 1, glow: 1, lanterns: 1, mist: 0 },
    { beetles: 1, glow: 1, lanterns: 0, mist: 1 },
    { beetles: 0, glow: 0, lanterns: 1, mist: 0 },
    { beetles: 0, glow: 1, lanterns: 1, mist: 1 },
    { beetles: 1, glow: 0, lanterns: 1, mist: 1 },
    { beetles: 1, glow: 1, lanterns: 0, mist: 0 },
]);

const SPOTS: readonly Pair[] = Object.freeze(scatter());

const DAYLIGHT = plan_gestures([], [
    { look: 'low', since: 1.2 },
    { look: 'calm', since: DAY_SECONDS },
    { look: 'glad', since: DAY_SECONDS * 3 + 0.8 },
    { look: 'calm', since: DAY_SECONDS * 4 },
]);

const LIGHTS = plan_gestures([{ film: 'raise', holds: CROWD_SECONDS + 1, since: 1.6 }], [
    { look: 'awe', since: CROWD_SECONDS * 0.5 },
    { look: 'worry', since: CROWD_SECONDS * 0.5 + 1.4 },
]);

interface Day {
    readonly beetles: number;
    readonly glow: number;
    readonly lanterns: number;
    readonly mist: number;
}

export const SCENE = direct({
    area: 'caves',
    camera: { focus: [0, 0, 0], tall: 500 },
    camera_narrow: { focus: [-38, 0, 0], tall: 900 },
    mood: GLOW,
    set: GROTTO,
    sharp: -170,
    steps: [
        { lasts: DAYS.length * DAY_SECONDS, mood: change_mood, show: change_days, still: 4.4 },
        { lasts: CROWD_SECONDS + 5, mood: calm_down, show: fill_up, still: CROWD_SECONDS + 2 },
    ],
    water: LAKE,
});

function calm_down(): Mood {
    const mood = weigh({ beetles: 1, glow: 0.7, lanterns: 0, mist: 0 });
    assert(mood.exposure > 0, 'the exposure is not positive');

    return mood;
}

function change_days(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const places = find_places(now);
    const { angela, ellie, mamas } = places;
    const { beetles, lanterns } = find_day(clock);

    return [
        carry(gesture(DAYLIGHT, now, angela), time),
        act({ clock: time, ...MOVES.look_around, place: ellie, sheet: 'ellie' }),
        act({ clock: time + 7, ...MOVES.look_around, place: mamas, sheet: 'mamas' }),
        glimmer(time),
        ...LANTERNS.map((x, index) => hang_on(ROPE, {
            color: 'warm',
            kind: at(KINDS, index),
            share: lanterns,
            x,
        }, time)),
        ...beetles < 0.02 ? [] : RUNNERS.map((z, index) => {
            const way = clock * (46 + index * 11 % 30) + index * 230;
            const back = index % 2 === 1;

            return crawl(steer({
                flip: back,
                lit: beetles,
                place: [wrap(back ? -way : way, FIELD) - FIELD / 2, 0, z],
                shell: index % 3 === 0 ? 'plum' : 'teal',
                way,
            }, give_room(places)));
        }),
    ];
}

function change_mood({ clock }: Now): Mood {
    assert(clock >= 0, 'the step time is negative');

    return weigh(find_day(clock));
}

function fill_up(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const places = find_places(now);
    const { angela, ellie, mamas } = places;

    const crowd = SPOTS.map(([x, z], index): Part => {
        const comes = CROWD_SECONDS * Math.sqrt(index / CROWD);
        const back = x > 0;
        const from = back ? FIELD / 2 : -FIELD / 2;
        const seconds = Math.abs(x - from) / 88;
        const share = clamp((clock - comes) / seconds, 0, 1);

        if (share <= 0) return {};

        return crawl(steer({
            flip: back,
            place: [mix(from, x, share), 0, z],
            shell: index % 3 === 0 ? 'plum' : 'teal',
            way: Math.abs(x - from) * share,
        }, give_room(places)));
    });

    return [
        carry(gesture(LIGHTS, now, angela), time),
        act({ clock: time, ...MOVES.asleep, place: ellie, sheet: 'ellie' }),
        act({ clock: time + 2, ...MOVES.loaf, place: mamas, sheet: 'mamas' }),
        glimmer(time),
        ...crowd,
        ...LANTERNS.map((x, index) => hang_on(ROPE, {
            color: 'grey',
            kind: at(KINDS, index),
            share: 0,
            x,
        }, time)),
    ];
}

function find_day(clock: number): Day {
    assert(clock >= 0, 'the step time is negative');

    const turn = clock / DAY_SECONDS;
    const index = Math.floor(turn) % DAYS.length;
    const [from, to] = [at(DAYS, index), at(DAYS, (index + 1) % DAYS.length)];
    const share = smooth(1 - CHANGE_SECONDS / DAY_SECONDS, 1, turn - Math.floor(turn));

    return {
        beetles: mix(from.beetles, to.beetles, share),
        glow: mix(from.glow, to.glow, share),
        lanterns: mix(from.lanterns, to.lanterns, share),
        mist: mix(from.mist, to.mist, share),
    };
}

function find_places({ aspect }: Now): Places {
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(SHIFT_NARROW > 0, 'the shift for the narrow picture is not positive');

    const near = aspect > 1 ? 0 : SHIFT_NARROW;

    return { angela: [-70 + near, 0, 0], ellie: [44 + near, 0, 24], mamas: [-172 + near, 0, 18] };
}

function scatter(): Pair[] {
    const random = create_random(17);
    const spots = Array.from({ length: CROWD }, (): Pair => [
        (random() - 0.5) * 760,
        mix(-150, 96, random()),
    ]);

    assert(spots.flat().every(Number.isFinite), 'a coordinate of a spot is not finite');

    return spots;
}

function weigh({ glow, mist }: Day): Mood {
    assert(glow >= 0, 'the glow is negative');
    assert(mist >= 0, 'the strength of the mist is negative');

    const [red, green, blue, thick] = GLOW.fog;
    const [begins, most, high, low] = GLOW.fog_reach;
    const dim = 0.35 + 0.65 * glow;

    return {
        ...GLOW,
        far: [GLOW.far[0] * dim, GLOW.far[1] * dim, GLOW.far[2] * dim, GLOW.far[3]],
        fog: [
            red + 0.08 * mist,
            green + 0.12 * mist,
            blue + 0.13 * mist,
            thick * (1 + 3 * mist),
        ],
        fog_reach: [begins - 260 * mist, most, high - 60 * mist, low + 2 * mist],
        glow: [GLOW.glow[0] * dim, GLOW.glow[1] * dim, GLOW.glow[2] * dim],
        sky: [GLOW.sky[0] * dim, GLOW.sky[1] * dim, GLOW.sky[2] * dim],
        sun_tint: [GLOW.sun_tint[0] * dim, GLOW.sun_tint[1] * dim, GLOW.sun_tint[2] * dim],
    };
}
