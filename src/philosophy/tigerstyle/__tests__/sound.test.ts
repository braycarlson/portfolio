import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    at,
    cross,
    distance,
    dot,
    length,
    normalize,
    VECTOR_UP,
    type Vector,
} from '@/philosophy/engine/vector';
import { INK_FIELDS, type Ink } from '../engine/ink';
import { ZeroCopy } from '../scenes/zero-copy/scene';
import { create_library } from './fakes';
import { play_run } from './stage';

const END_ON = 0.15;
const FACING = 4;
const FRAME = 1 / 20;
const RARE = 5;
const STRAIGHT = 0.95;
const WAY = 8;
const WIDTH = 11;

const RIBBONS = Object.freeze([
    { index: 0, name: 'words', points: 820 },
    { index: 1, name: 'threads', points: 96 },
] as const);

type Ribbon = typeof RIBBONS[number];

interface Worst {
    flip: number;
    seen: number;
    tear: number;
}

function inspect({ painted }: Ink, { points }: Ribbon, worst: Worst): void {
    assert(painted.length % (points * INK_FIELDS) === 0, 'the number of points is incorrect');
    assert(worst.seen >= 0, 'the number of visible points is negative');

    for (let index = 0; index < painted.length / INK_FIELDS; index += 1) {
        const first = index * INK_FIELDS;

        if ((painted[first + WIDTH] ?? 0) <= 0) continue;

        worst.seen += 1;

        if (index % points === points - 1) continue;

        const next = first + INK_FIELDS;
        const apart = distance(read_vector(painted, first), read_vector(painted, next));
        const [way, after] = [first, next].map((spot) => read_vector(painted, spot + WAY));
        worst.tear = Math.max(worst.tear, apart);

        if (dot(way ?? VECTOR_UP, after ?? VECTOR_UP) < STRAIGHT) continue;

        const [broad, turned] = [read_broad(painted, first), read_broad(painted, next)];

        if (Math.min(length(broad), length(turned)) < END_ON) continue;

        worst.flip = Math.min(worst.flip, dot(normalize(broad), normalize(turned)));
    }
}

function read_broad(lines: Float32Array, first: number): Vector {
    assert(lines.length > first, 'the point index is out of range');
    assert(first % INK_FIELDS === 0, 'the index is not at the start of a point');

    return cross(read_vector(lines, first + FACING), read_vector(lines, first + WAY));
}

function read_vector(lines: Float32Array, first: number): Vector {
    assert(lines.length > first + 2, 'the vector index is out of range');
    assert(first >= 0, 'the vector index is negative');

    return [lines[first] ?? 0, lines[first + 1] ?? 0, lines[first + 2] ?? 0];
}

async function listen(): Promise<readonly Worst[]> {
    const scene = await ZeroCopy.load(create_library());
    const worsts = RIBBONS.map((): Worst => ({ flip: 1, seen: 0, tear: 0 }));
    let frames = 0;
    let started = 0;

    for (const step of [0, 1, 2, 0]) {
        started = play_run(scene, { frame: FRAME, seconds: 12, started, step }, ({ inks }) => {
            frames += 1;

            if (frames % RARE > 0) return;

            for (const [slot, ribbon] of RIBBONS.entries()) {
                inspect(at(inks, ribbon.index), ribbon, at(worsts, slot));
            }
        });
    }

    assert(worsts.every(({ seen }) => seen > 0), 'a ribbon has no visible points');

    return worsts;
}

const WORSTS = Object.freeze(await listen());

afterAll(() => { mock.restore(); });

describe.each(RIBBONS.map(({ name }, index) => [name, at(WORSTS, index)] as const))(
    'the ribbon with the %s',
    (_, worst) => {
        test('does not flip over on straight sections', () => {
            expect(worst.flip).toBeGreaterThan(0.8);
        });

        test('has no large gaps between consecutive points', () => {
            expect(worst.tear).toBeLessThan(0.5);
        });
    },
);
