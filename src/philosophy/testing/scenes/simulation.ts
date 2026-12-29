import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import { crawl, steer } from '../cast/beetles';
import { spin, swing, turn } from '../cast/clockwork';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, RED, type Kind, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place, give_room, type Places } from '../cast/party';
import { direct } from '../engine/direct';
import type { Mood } from '../engine/moment';
import { GLOW, mix_moods } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import { find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { wrap } from '../engine/wrap';
import { glimmer, LAKE } from '../sets/caves';
import { AXLE, CLOCK, ROPE } from '../sets/clock';

const BACK_RATE = 1.6;
const DAY_SECONDS = 2.4;
const FAST = 14;
const FLY_FROM: Vector = Object.freeze([-470, 70, -40] as const);
const HOLD_SECONDS = 1.5;
const JAM = 4;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'drop', 'wide', 'round']);
const LANTERNS: readonly number[] = Object.freeze([-372, -250, -120, 268, 372]);
const NOTCH: Vector = Object.freeze([AXLE[0] - 122, 176, AXLE[2] + 6] as const);
const RUNNERS: readonly number[] = Object.freeze([0, 1, 2, 3, 4, 5]);
const RUN_FIELD = 1100;
const SWING = 11;
const TICK = 0.5;
const TICK_TURN = 7.5;

const JAMMED = JAM + HOLD_SECONDS;
const AGAIN = JAMMED + JAM / BACK_RATE + 0.4;

const NOON: Mood = Object.freeze({
    ...GLOW,
    far: [0.98, 1.02, 1.04, 75] as const,
    sky: [0.34, 0.44, 0.58] as const,
    sun_tint: [0.62, 0.66, 0.60] as const,
});

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'glad', since: 2 },
        { look: 'calm', since: 5 },
    ]),
    plan_gestures([], [
        { look: 'awe', since: 0.8 },
        { look: 'calm', since: 3.4 },
    ]),
    plan_gestures([
        { film: 'startle', holds: 0.8, since: JAM + 0.1 },
        { film: 'point', holds: 2.2, since: AGAIN + JAM - 1.4 },
    ], [
        { look: 'worry', since: JAM },
        { look: 'calm', since: AGAIN },
    ]),
]);

const HEARS = write_script('ellie', [0, 0], [
    { ...MOVES.sit, seconds: JAM + 0.25 },
    { ...MOVES.look_up, seconds: 60 },
]);

export const SCENE = direct({
    always: gather_round,
    area: 'caves',
    camera: { focus: [-20, 0, 0], tall: 540, wide: 660 },
    camera_narrow: { focus: [70, 0, 0], tall: 960 },
    mood: GLOW,
    set: CLOCK,
    sharp: -135,
    steps: [
        { show: run_clock, still: 3.3 },
        { mood: turn_days, show: run_fast, still: 3 },
        { lasts: AGAIN + JAMMED + 1, show: run_again, still: JAM + 0.6 },
    ],
    water: LAKE,
});

function gather_round(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { angela, ellie, mamas } = find_places(now);
    const calm = { clock: time + 2, ...MOVES.look_around };

    return [
        carry(gesture(at(GESTURES, now.step), now, angela), time),
        act({ clock: time, ...MOVES.look_up, place: mamas, sheet: 'mamas' }),
        act({ ...now.step < 2 ? calm : perform(HEARS, clock), place: ellie, sheet: 'ellie' }),
        glimmer(time),
    ];
}

function light_row(lights: readonly Light[], time: number): Part[] {
    assert(lights.length === LANTERNS.length, 'the numbers of lights and lanterns differ');
    assert(time >= 0, 'the time is negative');

    return lights.map((light, index) => (
        hang_on(ROPE, { ...light, kind: at(KINDS, index), x: at(LANTERNS, index) }, time)
    ));
}

function run_again(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const inside = clock < AGAIN
        ? clock < JAMMED ? Math.min(clock, JAM) : JAM - (clock - JAMMED) * BACK_RATE
        : clock - AGAIN;

    const second = clamp(inside, 0, JAM);
    const share = second / JAM;
    const flown = smooth(0, 1, share);
    const stuck = second >= JAM;
    const wave = Math.sin(second * 7) * 9 * (1 - flown);

    const place: Vector = [
        mix(FLY_FROM[0], NOTCH[0], share),
        mix(FLY_FROM[1], NOTCH[1], flown) + 90 * flown * (1 - flown) + wave,
        mix(FLY_FROM[2], NOTCH[2], share),
    ];

    const flap = Math.floor(second * 16) % 2 === 0 ? 'flying' as const : 'opening' as const;
    const light = stuck ? { color: 'red' as const, share: 1.1 } : flare('warm', 9);

    return [
        ...show_clock(find_tick(second + 8)),
        ...light_row(LANTERNS.map(() => light), time),
        crawl({ place, pose: stuck ? 'startled' : flap, shell: 'teal', way: 0 }),
        { halos: stuck ? [{ place: NOTCH, power: 0.30, size: 46, tint: RED }] : [] },
    ];
}

function find_places(now: Now): Places {
    assert(now.aspect > 0, 'the aspect ratio is not positive');
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return {
        angela: choose_place(now, [-210, 0, 0], [-70, 0, -20]),
        ellie: choose_place(now, [-304, 0, 16], [-100, 0, 22]),
        mamas: choose_place(now, [-104, 0, 28], [6, 0, 28]),
    };
}

function find_tick(second: number): number {
    assert(second >= 0, 'the number of seconds is negative');

    const whole = Math.floor(second / TICK);
    const tick = whole + smooth(0, 0.35, second / TICK - whole);
    assert(tick >= whole, 'the tick is less than the number of completed ticks');

    return tick;
}

function run_clock(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        ...show_clock(find_tick(time)),
        ...light_row(LANTERNS.map(() => flare('warm', 9)), time),
    ];
}

function run_fast(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const posts = give_room(find_places(now));

    const beetles = RUNNERS.map((index) => {
        const back = index % 3 === 2;
        const way = clock * (150 + index * 37 % 90) + index * 210;
        const x = wrap(back ? -way : way, RUN_FIELD) - RUN_FIELD / 2;

        return crawl(steer({
            flip: back,
            place: [x, 0, 62 - index * 27],
            shell: index % 2 === 0 ? 'teal' : 'plum',
            way,
        }, posts));
    });

    const lights = LANTERNS.map((_, index) => {
        const beat = wrap(clock * 0.9 + index * 0.37, 1.9);

        return beat < 0.5 ? flare('red', beat) : flare('warm', beat - 0.5);
    });

    return [...show_clock(clock * FAST), ...beetles, ...light_row(lights, time)];
}

function show_clock(ticks: number): Part[] {
    assert(ticks >= 0, 'the number of ticks is negative');

    const [x, y, z] = AXLE;
    const wheel = ticks * TICK_TURN;
    const beat = Math.sin(ticks * Math.PI / 2);
    const minute = ticks * TICK_TURN;

    return [{
        lamps: [{ place: [x, y, z + 120], reach: 480, tint: [0.72, 0.56, 0.36] }],
        sprites: [
            spin('big', [x - 134, y - 40, z - 8], wheel),
            spin('middle', [x + 140, y + 34, z - 7], -wheel * 1.4),
            spin('small', [x + 134, y - 42, z - 6], wheel * 2),
            swing([x, y - 8, z - 5], beat * SWING),
            {
                cast: 0,
                frame: find_thing('clock', 'face'),
                glow: 0.55,
                place: AXLE,
                sheet: 'clock',
            },
            turn('hour', [x, y, z + 1], minute / 12 + 60),
            turn('minute', [x, y, z + 2], minute),
        ],
    }];
}

function turn_days({ clock }: Now): Mood {
    assert(clock >= 0, 'the step time is negative');

    const day = 0.5 - 0.5 * Math.cos(clock / DAY_SECONDS * Math.PI * 2);

    return mix_moods(GLOW, NOON, day);
}
