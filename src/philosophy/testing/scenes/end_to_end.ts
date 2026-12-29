import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { find_height, string_up, type Garland } from '../cast/garlands';
import { find_look, gesture, plan_gestures, type Look } from '../cast/gestures';
import { flare, hang, type Kind } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { find_speed, walk_clock } from '../engine/actors';
import { direct } from '../engine/direct';
import { find_link, type Shown } from '../engine/links';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import { count_run, find_passed, name_stop, plan_runs } from '../engine/runs';
import { perform, write_script } from '../engine/script';
import { find_film, find_thing } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { PERIOD, wrap } from '../engine/wrap';
import { BAY, breathe } from '../sets/harbor';
import { sort_deep } from '../sets/plants';
import { LAST, STREET } from '../sets/street';

const DOOR = 128;
const EARLY = 40;
const HEAD = 40;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'wide', 'drop', 'oval', 'round']);
const LANTERNS = 9;
const LEADER = 66;
const LONG_AGO = 60;
const REST = 3.6;
const SPEED = find_speed('angela', 'walk');
const TURN = find_film('mamas', 'carry').stride / 2;
const WAY = LAST[0] - DOOR + PERIOD;
const HERS = at(plan_runs('angela', [{ film: 'walk', long: WAY, rate: 1 }], false), 0);
const SECONDS = count_run(HERS);
const FIRST = at(plan_runs('mamas', [{ ...MOVES.carry, long: WAY - EARLY }], false), 0);
const THEIRS = at(plan_runs('ellie', [{ ...MOVES.follow, long: WAY }], false), 0);

const HALTS = Object.freeze({
    ellie: name_stop('ellie', 'trot', WAY + THEIRS.phase),
    mamas: name_stop('mamas', 'carry', WAY - EARLY + FIRST.phase + TURN),
});

const ROPE: Garland = Object.freeze({
    knots: [
        [-PERIOD / 2, 330],
        [-PERIOD / 4, 352],
        [0, 330],
        [PERIOD / 4, 352],
        [PERIOD / 2, 330],
    ] as const,
    sag: 42,
    z: -96,
});

const PLACES: readonly Vector[] = Object.freeze(Array.from({ length: LANTERNS }, (_, index) => {
    const x = ((index + 0.5) / LANTERNS - 0.5) * PERIOD;

    return [x, find_height(ROPE, x), ROPE.z + 1] as const;
}));

const ARRIVES: readonly Look[] = Object.freeze([
    { look: 'low', since: 2.2 },
    { look: 'calm', since: 5 },
    { look: 'low', since: 8.4 },
    { look: 'calm', since: 10.6 },
    { look: 'glad', since: SECONDS + 0.2 },
]);

const THANKS = plan_gestures([{ film: 'crouch', holds: 8.4, since: 1 }], [
    { look: 'low', since: 0 },
    { look: 'glad', since: 9 },
    { look: 'calm', since: 13.4 },
]);

const PETTED = write_script('mamas', [LEADER - EARLY, -4], [
    { ...MOVES.sit, seconds: 1.5 },
    { ...MOVES.purr, seconds: 8.1 },
    MOVES.look_around,
]);

export const SCENE = direct({
    area: 'town',
    camera: { focus: [30, 0, 0], tall: 540 },
    camera_narrow: { focus: [10, 0, 0], tall: 900 },
    mood: MORNING,
    set: sort_deep([...STREET, ...string_up(ROPE)]),
    steps: [
        { lasts: SECONDS + REST, show: deliver, still: 4.2 },
        { show: keep_few, still: 3 },
    ],
    water: BAY,
    way: find_way,
});

function deliver(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const way = find_way(now);
    const walks = clock < SECONDS;
    const leads = clock < count_run(FIRST);
    const led = find_passed(FIRST, clock);

    return [
        breathe(time, 0, way),
        carry({
            clock: walks ? walk_clock('angela', 'walk', way + HERS.phase) : time,
            film: walks ? 'walk' : 'stand',
            look: find_look(ARRIVES, clock),
            place: [-44, 0, 0],
        }, time),
        act({
            ...walks
                ? { clock: walk_clock('ellie', 'trot', way + THEIRS.phase), film: 'trot' }
                : halt('ellie', 'stand', clock - SECONDS, time),
            place: choose_place(now, [-158, 0, 26], [-112, 0, 44]),
            sheet: 'ellie',
        }),
        act({
            ...leads
                ? { clock: walk_clock('mamas', 'carry', led + FIRST.phase + TURN), film: 'carry' }
                : halt('mamas', 'hold', clock - count_run(FIRST), time),
            place: [LEADER + led - way, 0, 14],
            sheet: 'mamas',
        }),
        ...light_way(way, clock - SECONDS, time),
    ];
}

function find_way({ clock, step }: Now): number {
    assert(clock >= 0, 'the step time is negative');
    assert(step >= 0, 'the step index is negative');

    const way = step === 0 ? find_passed(HERS, clock) : WAY;
    assert(way <= WAY, 'the covered distance exceeds the length of the walk');

    return way;
}

function halt(cat: keyof typeof HALTS, still: string, since: number, time: number): Shown {
    assert(cat in HALTS, 'the stop of the cat is missing');
    assert(still.length > 0, 'the film name is empty');
    assert(since >= 0, 'the time since the stop is negative');
    assert(time >= since, 'the scene time is less than the time since the stop');

    return find_link(cat, [HALTS[cat], still], since) ?? { clock: time, film: still };
}

function keep_few(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;

    return [
        breathe(time, 0, WAY),
        carry(gesture(THANKS, now, [-44, 0, 0]), time),
        act({
            clock: time,
            ...MOVES.wash,
            place: choose_place(now, [-158, 0, 26], [-112, 0, 44]),
            sheet: 'ellie',
        }),
        act(perform(PETTED, clock)),
        {
            sprites: [{
                cast: 0,
                frame: find_thing('props', 'letter'),
                place: [DOOR + 10, 0, -92],
                sheet: 'props',
            }],
        },
        ...light_way(WAY, LONG_AGO, time),
    ];
}

function light_way(way: number, since: number, time: number): Part[] {
    assert(way >= 0, 'the distance is negative');
    assert(Number.isFinite(since), 'the time since the arrival is not finite');
    assert(time >= 0, 'the time is negative');

    const lanterns = PLACES.map(([x, y, z], index): Part => {
        const far = wrap(x + PERIOD / 2, PERIOD) - PERIOD / 2;
        const world = far < HEAD - PERIOD / 4 ? far + PERIOD : far;
        const place: Vector = [wrap(world - way + PERIOD / 2, PERIOD) - PERIOD / 2, y, z];
        const kind = at(KINDS, index % KINDS.length);

        return hang({ ...flare('warm', (HEAD + way - world) / SPEED), kind, place, time });
    });

    const [x, y, z] = LAST;
    const door: Vector = [x - way + PERIOD, y, z];

    return [...lanterns, hang({ ...flare('warm', since), kind: 'drop', place: door, time })];
}
