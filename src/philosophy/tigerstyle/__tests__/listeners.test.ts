import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    add,
    at,
    cross,
    distance,
    dot,
    normalize,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { INK_FIELDS } from '../engine/ink';
import { load_scene } from '../scenes';
import { FRAME } from './chance';
import { create_library } from './fakes';
import { find_rig, read_fixed, read_joint } from './joints';
import { list_points, load_skin, read_point } from './skin';
import { play_run, read_cast, skip } from './stage';
import address from '../scenes/dimensionality/cast.bin?url';
import layout from '../scenes/dimensionality/cast.json';
import type { Cast } from '../engine/cast';
import type { Picture } from '../engine/scene';

const CELL = 0.006;
const CELLS = 4096;
const DEGREES = 180 / Math.PI;
const LISTENERS = Object.freeze(['a_', 'b_', 'c_'] as const);
const LONG = 60_000;
const LOOKED = 0.25;

interface Seen {
    readonly cell: number;
    readonly deep: number;
}

const library = create_library();
const scene = await load_scene('dimensionality', library);
const skin = await load_skin(layout, address);

const bodies = list_points(skin, (bone) => (
    LISTENERS.some((prefix) => bone.startsWith(prefix))
));

afterAll(() => {
    mock.restore();
});

function find_room({ casts, inks, shot }: Picture): number {
    assert(inks.length > 0, 'the picture has no inks');
    assert(casts.length > 1, 'the picture has fewer than 2 casts');
    assert(shot.angle > 0, 'the angle of the shot is not positive');

    const cast = at(casts, 1);
    const { painted } = at(inks, 0);
    const farthest = new Map<number, number>();
    const ahead = normalize(subtract(shot.goal, shot.eye));

    for (const point of bodies) {
        const { cell, deep } = look(shot.eye, ahead, read_point(cast, skin, point));
        farthest.set(cell, Math.max(farthest.get(cell) ?? 0, deep));
    }

    let least = Infinity;

    for (let first = 0; first < painted.length; first += INK_FIELDS) {
        const [x, y, z] = [painted[first], painted[first + 1], painted[first + 2]];
        const { cell, deep } = look(shot.eye, ahead, [x ?? 0, y ?? 0, z ?? 0]);
        least = Math.min(least, deep - (farthest.get(cell) ?? -Infinity));
    }

    assert(least > -Infinity, 'the smallest distance is negative infinity');

    return least;
}

function look(eye: Vector, ahead: Vector, place: Vector): Seen {
    assert(distance(eye, place) > 0, 'the distance between the eye and the point is zero');
    assert(dot(ahead, ahead) > 0, 'the view direction has zero length');

    const right = normalize(cross(ahead, [0, 1, 0]));
    const off = subtract(place, eye);
    const deep = dot(off, ahead);
    const column = Math.floor(dot(off, right) / deep / CELL);
    const row = Math.floor(dot(off, cross(right, ahead)) / deep / CELL);

    return { cell: column * CELLS + row, deep };
}

function read_face(cast: Cast, prefix: string): Vector {
    assert(cast.poses.length > 0, 'the list of poses is empty');
    assert(prefix.length > 0, 'the prefix of the listener is empty');

    const { names, rest } = find_rig(cast, prefix);
    const head = at(rest, names.indexOf('Head'));
    const nose = read_fixed(cast, `${prefix}Head`, add(head, [0, 0, 1]));

    return subtract(nose, read_joint(cast, prefix, 'Head'));
}

describe('the listeners at the bar', () => {
    test('are more than 0.5 in front of the painted sound', () => {
        const rooms: number[] = [];
        let started = play_run(scene, { frame: FRAME, seconds: 6, started: 0, step: 0 }, skip);

        for (const [step, seconds] of [[1, 9], [2, 3], [1, 3], [0, 1]] as const) {
            const run = { frame: FRAME, seconds, started, step };
            let looked = 0;

            started = play_run(scene, run, (picture, since) => {
                if (since < looked) return;

                looked += LOOKED;
                rooms.push(find_room(picture));
            });
        }

        expect(rooms.filter(Number.isFinite).length).toBeGreaterThan(50);
        expect(Math.min(...rooms)).toBeGreaterThan(0.5);
    }, LONG);

    test('turn their heads by more than 40 degrees without fast movements', () => {
        const run = { frame: FRAME, started: 20, step: 1 };
        const faces = LISTENERS.map((): Vector[] => []);
        play_run(scene, { ...run, seconds: 2, step: 0 }, skip);

        play_run(scene, { ...run, seconds: 20 }, (picture) => {
            for (const [index, prefix] of LISTENERS.entries()) {
                at(faces, index).push(read_face(read_cast(picture, 1), prefix));
            }
        });

        for (const seen of faces) {
            const speeds = seen.slice(1).map((face, index) => (
                distance(face, at(seen, index)) / FRAME * DEGREES
            ));
            const jerks = speeds.slice(1).map((speed, index) => (
                Math.abs(speed - at(speeds, index))
            ));
            const ways = seen.slice(120).map(([x, , z]) => Math.atan2(x, z) * DEGREES);

            expect(Math.max(...speeds)).toBeLessThan(60);
            expect(Math.max(...jerks)).toBeLessThan(3);
            expect(Math.max(...ways) - Math.min(...ways)).toBeGreaterThan(40);
        }
    }, LONG);
});
