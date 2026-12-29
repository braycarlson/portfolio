import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { find_height, string_up, type Garland } from '../cast/garlands';
import { find_look, type Look } from '../cast/gestures';
import { flare, hang, type Kind } from '../cast/lanterns';
import { act, carry } from '../cast/party';
import { find_speed, walk_clock } from '../engine/actors';
import { choose_camera } from '../engine/direct';
import type { Beam, Moment } from '../engine/moment';
import { DUSK } from '../engine/moods';
import { compose, type Part } from '../engine/parts';
import type { Camera } from '../engine/view';
import type { Now, Scene } from '../engine/watch';
import { PERIOD, wrap } from '../engine/wrap';
import { sort_deep } from '../sets/plants';
import { FIREFLIES, plant_woods } from '../sets/woods';

const AHEAD = 24;
const CAMERA = Object.freeze<Camera>({ focus: [30, 0, 0], tall: 540 });
const CAMERA_NARROW = Object.freeze<Camera>({ focus: [-5, 0, 0], tall: 760 });
const LAG = 0.21;
const LOOKS_SECONDS = 17;
const SPEED = find_speed('angela', 'walk');

const BEAMS: readonly { readonly wide: number; readonly x: number; readonly z: number }[] =
    Object.freeze([
        { wide: 190, x: 120, z: -180 },
        { wide: 130, x: 520, z: -320 },
        { wide: 210, x: 980, z: -210 },
        { wide: 150, x: 1390, z: -350 },
        { wide: 180, x: 1760, z: -240 },
    ]);

const KINDS: readonly Kind[] = Object.freeze(['round', 'drop', 'oval', 'round', 'wide', 'oval']);
const LANTERNS = 12;

const LOOKS: readonly Look[] = Object.freeze([
    { look: 'low', since: 3 },
    { look: 'calm', since: 5.6 },
    { look: 'glad', since: 9 },
    { look: 'calm', since: 12 },
]);

const ROPE: Garland = Object.freeze({
    knots: [
        [-PERIOD / 2, 266],
        [-PERIOD / 4, 292],
        [0, 266],
        [PERIOD / 4, 292],
        [PERIOD / 2, 266],
    ] as const,
    sag: 44,
    z: -205,
});

const PLACES = Object.freeze(Array.from({ length: LANTERNS }, (_, index): Vector => {
    const x = ((index + 0.5) / LANTERNS - 0.5) * PERIOD;

    return [x, find_height(ROPE, x), ROPE.z + 1];
}));

const WOODS = Object.freeze(sort_deep([...plant_woods(11), ...string_up(ROPE)]));

export const SCENE = Object.freeze<Scene>({
    area: 'forest',
    lasts: [Infinity],
    read,
    stills: [4],
});

function light_lantern(kind: Kind, [x, y, z]: Vector, time: number): Part {
    assert(y > 0, 'the y coordinate of the lantern is not positive');
    assert(z < 0, 'the z coordinate of the lantern is not negative');
    assert(Math.abs(x) <= PERIOD, 'the x coordinate of the lantern is out of range');
    assert(kind.length > 0, 'the kind of the lantern is empty');
    assert(time >= 0, 'the time is negative');

    const place: Vector = [pass(x, time), y, z];

    return hang({ ...flare('warm', (AHEAD - place[0]) / SPEED), kind, place, time });
}

function pass(x: number, time: number): number {
    assert(Number.isFinite(x), 'the x coordinate is not finite');
    assert(time >= 0, 'the time is negative');

    return wrap(x - SPEED * time + PERIOD / 2, PERIOD) - PERIOD / 2;
}

function read(now: Now): Moment {
    assert(now.aspect > 0, 'the aspect ratio is not positive');
    assert(now.time >= 0, 'the scene time is negative');

    const { time } = now;
    const way = SPEED * time;

    const beams = BEAMS.map(({ wide, x, z }, index): Beam => ({
        place: [pass(x, time), 0, z],
        seed: index,
        strands: 9 + index * 3,
        strength: 1,
        tall: 760,
        wide,
    }));

    return compose({
        area: 'forest',
        camera: choose_camera(now, CAMERA, CAMERA_NARROW),
        mood: DUSK,
        parts: [
            { beams, motes: [FIREFLIES] },
            carry({
                clock: walk_clock('angela', 'walk', way),
                film: 'walk',
                look: find_look(LOOKS, time % LOOKS_SECONDS),
                place: [0, 0, 0],
            }, time),
            act({
                clock: walk_clock('ellie', 'trot', way),
                film: 'trot',
                place: [-112, 0, 24],
                sheet: 'ellie',
            }),
            act({
                clock: walk_clock('mamas', 'trot', way) + LAG,
                film: 'trot',
                place: [100, 0, -16],
                sheet: 'mamas',
            }),
            ...PLACES.map((place, index) => light_lantern(at(KINDS, index % 6), place, time)),
        ],
        set: WOODS,
        time,
        way,
    });
}
