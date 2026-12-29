import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';
import { gather, steer, type Beetle } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT, type Kind, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place, give_room, type Places } from '../cast/party';
import { direct } from '../engine/direct';
import type { Mood } from '../engine/moment';
import { mix_moods, MORNING, SUNSET } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script } from '../engine/script';
import type { Now } from '../engine/watch';
import { BAY, breathe, HARBOR, ROPE } from '../sets/harbor';

const DAY_SECONDS = 26;
const EDGE = 640;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'wide', 'drop', 'round', 'oval']);
const LANTERNS: readonly number[] = Object.freeze([-300, -176, -58, 70, 190, 310]);
const LATE = 17;
const LINE_GAP = 0.62;
const LINE_SPEED = 128;
const LINE_Z = 44;
const LOST: readonly number[] = Object.freeze([13.2, 10.4, 12.2, 8.2, 11.4, 13.8]);
const MAMAS: Vector = Object.freeze([116, 0, -8] as const);
const STAY_EVERY = 3;
const WAVES = 8;
const WAVE_SECONDS = 1.7;

const RUNNERS: readonly Runner[] = Object.freeze(line_up());
const STAYS: readonly Stay[] = Object.freeze(find_stays());

const NEAT = write_script('ellie', [0, 0], [
    { ...MOVES.sit, seconds: 5 },
    MOVES.wash,
    MOVES.wash,
    MOVES.wash,
    MOVES.look_around,
]);

const WATCHER = write_script('mamas', [MAMAS[0], MAMAS[2]], [
    { ...MOVES.sit, seconds: 6 },
    MOVES.rise,
    { ...MOVES.heed, seconds: 60 },
]);

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'startle', holds: 4.4, since: Math.min(...LOST) + 0.2 }], [
        { look: 'low', since: 2 },
        { look: 'calm', since: 4.8 },
        { look: 'worry', since: Math.min(...LOST) },
    ]),
    plan_gestures([], [
        { look: 'low', since: 3 },
        { look: 'calm', since: 6.4 },
        { look: 'low', since: 11 },
        { look: 'awe', since: DAY_SECONDS * 0.72 },
        { look: 'worry', since: DAY_SECONDS * 0.72 + 1.4 },
    ]),
]);

interface Runner {
    readonly shell: 'plum' | 'teal';
    readonly speed: number;
    readonly start: number;
    readonly z: number;
}

interface Stay {
    readonly x: number;
    readonly z: number;
}

export const SCENE = direct({
    area: 'town',
    camera: { focus: [0, 0, 0], tall: 500 },
    camera_narrow: { focus: [6, 0, 0], tall: 900 },
    mood: MORNING,
    set: HARBOR,
    steps: [
        { lasts: LATE, show: double, still: 9.6 },
        { lasts: DAY_SECONDS, mood: pass_day, show: run_all_day, still: 13 },
    ],
    water: BAY,
});

function double(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    const beetles = RUNNERS.flatMap(({ shell, speed, start, z }): Beetle[] => {
        const way = speed * (clock - start);

        return way < 0 || way > EDGE * 2 ? [] : [{ place: [way - EDGE, 0, z], shell, way }];
    });

    const lights = LOST.map((end, index): Light => {
        if (clock < end) return { color: 'warm', share: 1 };

        return index === 3 ? flare('red', clock - end) : OUT;
    });

    return [
        ...stand_by(now),
        act(perform(WATCHER, clock)),
        gather(beetles.map((beetle) => steer(beetle, give_room(find_places(now))))),
        ...light_row(lights, time),
    ];
}

function find_places(now: Now): Places {
    assert(now.aspect > 0, 'the aspect ratio is not positive');
    assert(MAMAS[1] === 0, 'the y coordinate of Mamas is not 0');

    return {
        angela: [0, 0, 0],
        ellie: choose_place(now, [-122, 0, 24], [-78, 0, 24]),
        mamas: MAMAS,
    };
}

function find_stays(): Stay[] {
    const random = create_random(29);
    const count = Math.floor(DAY_SECONDS / LINE_GAP / STAY_EVERY);
    assert(count > 0, 'the number of stop positions is not positive');

    return Array.from({ length: count }, (): Stay => ({
        x: mix(-330, 380, random()),
        z: random() > 0.5 ? mix(66, 104, random()) : mix(-112, -34, random()),
    }));
}

function light_row(lights: readonly Light[], time: number): Part[] {
    assert(lights.length === LANTERNS.length, 'the numbers of lights and lanterns differ');
    assert(time >= 0, 'the time is negative');

    return lights.map((light, index) => (
        hang_on(ROPE, { ...light, kind: at(KINDS, index), x: at(LANTERNS, index) }, time)
    ));
}

function line_up(): Runner[] {
    const random = create_random(41);

    const waves = Array.from({ length: WAVES }, (_, wave) => (
        Array.from({ length: 2 ** wave }, (__, index): Runner => ({
            shell: index % 3 === 2 ? 'plum' : 'teal',
            speed: 340 + random() * 90,
            start: wave * WAVE_SECONDS + random() * Math.min(wave, 4) * 0.42,
            z: wave < 2 ? 50 + index * 26 : mix(-108, 104, random()),
        }))
    ));

    const runners = waves.flat();
    assert(runners.length === 2 ** WAVES - 1, 'the number of beetles is incorrect');

    return runners;
}

function pass_day({ clock }: Now): Mood {
    assert(clock >= 0, 'the step time is negative');

    return mix_moods(MORNING, SUNSET, smooth(DAY_SECONDS * 0.3, DAY_SECONDS * 0.85, clock));
}

function run_all_day(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const count = Math.ceil(clock / LINE_GAP);

    const beetles = Array.from({ length: count }, (_, index): Beetle[] => {
        const way = (clock - index * LINE_GAP) * LINE_SPEED;
        const shell = index % 4 === 1 ? 'plum' : 'teal';

        if (index % STAY_EVERY < STAY_EVERY - 1) {
            const x = way - EDGE;

            return x > EDGE ? [] : [{ place: [x, 0, LINE_Z], shell, way }];
        }

        const { x, z } = at(STAYS, Math.floor(index / STAY_EVERY) % STAYS.length);
        const far = x + EDGE;
        const share = smooth(far - 130, far, way);
        const lies = way > far + 60;

        return [{
            place: [Math.min(way, far) - EDGE, 0, mix(LINE_Z, z, share)],
            shell: lies ? 'teal' : shell,
            way: Math.min(way, far),
        }];
    });

    const lights = LANTERNS.map((_, index) => (
        flare('warm', clock - DAY_SECONDS * 0.5 - index * 0.3)
    ));

    return [
        ...stand_by(now),
        act({ clock: time + 2, ...MOVES.loaf, place: MAMAS, sheet: 'mamas' }),
        gather(beetles.flat().map((beetle) => steer(beetle, give_room(find_places(now))))),
        ...light_row(lights, time),
    ];
}

function stand_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const { angela, ellie } = find_places(now);
    const acts = now.step === 0 ? { clock: time + 2, ...MOVES.sit } : perform(NEAT, clock);

    return [
        breathe(time),
        carry(gesture(at(GESTURES, now.step), now, angela), time),
        act({ ...acts, place: ellie, sheet: 'ellie' }),
    ];
}
