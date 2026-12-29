import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { burst, crawl } from '../cast/beetles';
import { find_look, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, OUT, type Light } from '../cast/lanterns';
import { find_strike, MOVES } from '../cast/moves';
import { act, carry } from '../cast/party';
import { find_spot } from '../cast/paths';
import { stand_post } from '../cast/posts';
import { direct, pan } from '../engine/direct';
import { DUSK } from '../engine/moods';
import type { Part } from '../engine/parts';
import { perform, write_script, type Beat } from '../engine/script';
import type { Now } from '../engine/watch';
import { ASIDE, BANK, BURROWS, hang_row, lodge, stand_aside } from '../sets/bank';
import { FIREFLIES } from '../sets/woods';

const BEYOND: Vector = Object.freeze([376, 0, -30] as const);
const BOTTOM = 0;
const COMES = 1.4;
const GAP: readonly Pair[] = Object.freeze([[276, -99], [320, -86], [338, 22]]);
const GLOW = 0.4;
const MIDDLE: Vector = Object.freeze([-50, 0, -58] as const);
const PAWS = 34;
const REACH = 65;
const SEAT = -112;
const SQUEEZE = 1.2;
const TOP = 4;
const WAY = 170;

const CATCH: readonly Beat[] = Object.freeze([
    MOVES.lurk,
    MOVES.wiggle,
    MOVES.leap,
    MOVES.sit_back,
    { ...MOVES.look_up, seconds: 60 },
]);

const HUNTER = write_script('ellie', [-520, 22], [
    { ...MOVES.hurry, to: [at(BURROWS, BOTTOM) - REACH - PAWS, 22] },
    MOVES.lurk,
    MOVES.leap,
    MOVES.sit_back,
    { ...MOVES.look_up, seconds: 0.9 },
    MOVES.rise,
    { film: 'trot', to: [SEAT, 22] },
    MOVES.settle,
    { ...MOVES.sit, seconds: 60 },
]);

const LATER = write_script('mamas', [30, -14], [
    { ...MOVES.sit, seconds: 2.2 },
    MOVES.rise,
    { film: 'trot', to: [at(BURROWS, TOP) - REACH - PAWS, 22] },
    ...CATCH,
]);

const FURTHER = write_script('mamas', [at(BURROWS, TOP) - PAWS, 22], [
    MOVES.rise,
    { film: 'walk', to: [at(GAP, GAP.length - 1)[0] - REACH - PAWS, 22] },
    ...CATCH,
]);

const FOLLOWER = write_script('ellie', [SEAT, 22], [
    MOVES.rise,
    { film: 'trot', to: [128, 22] },
    MOVES.settle,
    { ...MOVES.sit, seconds: 60 },
]);

const [WALK, WALK_NARROW] = [ASIDE, MIDDLE].map(([x, , z]) => (
    write_script('angela', [x, z], [
        { film: 'walk', to: [44, -36] },
        { film: 'stand', seconds: 60 },
    ])
)) as [ReturnType<typeof write_script>, ReturnType<typeof write_script>];

const CAUGHT_FIRST = find_strike(HUNTER);
const CAUGHT_LAST = find_strike(LATER);
const CAUGHT_OUTSIDE = find_strike(FURTHER);

const LOOKS: readonly Gestures[] = Object.freeze([
    plan_gestures([], [
        { look: 'low', since: 0.8 },
        { look: 'glad', since: CAUGHT_LAST + GLOW + 0.2 },
    ]),
    plan_gestures([], [
        { look: 'awe', since: COMES + SQUEEZE * 0.6 },
        { look: 'worry', since: COMES + SQUEEZE + 0.8 },
        { look: 'glad', since: CAUGHT_OUTSIDE + GLOW + 0.3 },
    ]),
]);

export const SCENE = direct({
    always: fly,
    area: 'forest',
    camera: { focus: [-30, 0, 0], tall: 450 },
    camera_narrow: { focus: [-126, 0, 0], tall: 960 },
    mood: DUSK,
    set: BANK,
    steps: [
        {
            camera_narrow: pan(
                { focus: [-126, 0, 0], tall: 960 },
                { focus: [68, 0, 0], tall: 960 },
                [3.9, 11.4],
            ),
            lasts: 13,
            show: catch_both,
            still: 5.6,
        },
        {
            camera: { focus: [130, 0, 0], tall: 450 },
            camera_narrow: { focus: [196, 0, 0], tall: 960 },
            lasts: 12,
            show: go_beyond,
            still: 3.4,
        },
    ],
});

function catch_both(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const lights: Light[] = BURROWS.map(() => OUT);
    lights[BOTTOM] = flare('warm', clock - CAUGHT_FIRST - GLOW);
    lights[TOP] = flare('warm', clock - CAUGHT_LAST - GLOW);

    return [
        stand_aside(now, MIDDLE, at(LOOKS, 0)),
        act(perform(HUNTER, clock)),
        act(perform(LATER, clock)),
        lodge({ caught: CAUGHT_FIRST, comes: 0.4, index: BOTTOM, shell: 'teal' }, clock),
        lodge({ caught: CAUGHT_LAST, comes: 1, index: TOP, shell: 'plum' }, clock),
        ...hang_row(lights, time),
    ];
}

function fly(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    return [{ motes: [FIREFLIES] }];
}

function go_beyond(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { aspect, clock, time } = now;

    const lights = BURROWS.map((_, index) => (
        index === BOTTOM || index === TOP ? flare('warm', 9) : OUT
    ));

    const beyond = clock < CAUGHT_OUTSIDE + GLOW
        ? flare('red', clock - COMES - SQUEEZE)
        : flare('warm', clock - CAUGHT_OUTSIDE - GLOW);

    return [
        carry({
            ...perform(aspect > 1 ? WALK : WALK_NARROW, clock),
            look: find_look(at(LOOKS, 1).looks, clock),
        }, time),
        act(perform(FOLLOWER, clock)),
        act(perform(FURTHER, clock)),
        squeeze(clock, CAUGHT_OUTSIDE),
        ...hang_row(lights, time),
        stand_post(BEYOND, beyond, time),
    ];
}

function squeeze(clock: number, caught: number): Part {
    assert(clock >= 0, 'the step time is negative');
    assert(caught > COMES + SQUEEZE, 'the catch is not later than the end of the route');

    const share = smooth(COMES, COMES + SQUEEZE, clock);
    const [x, z] = find_spot(GAP, share);

    if (clock >= caught) return burst([x, 0, z], clock - caught);

    return crawl({ place: [x, 0, z], shell: 'teal', way: share * WAY });
}
