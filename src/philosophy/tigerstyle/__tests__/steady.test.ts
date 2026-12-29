import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { load_scene } from '../scenes';
import { load_program } from '../scenes/programs';
import { create_library } from './fakes';
import { load_skin, read_point, type Skin } from './skin';
import { play_run, skip, type Run } from './stage';
import { create_trace, find_leap, SUDDEN, type Trace } from './trace';
import type { Cast, CastLayout } from '../engine/cast';
import type { Library } from '../engine/library';
import type { Scene } from '../engine/scene';
import type { Cue } from '../sound/cue';

const COARSE = 1 / 15;
const FINE = 1 / 240;
const LONG = 60_000;
const NEAR = 0.1;
const SETTLED = 4;
const SNAPS: readonly string[] = Object.freeze(['RightFinger1', 'RightFinger3']);
const STEPS = Object.freeze([0, 1, 2] as const);
const TURNS_MOST = 1000;

const PAGES = Object.freeze([
    'assertions',
    'biodigital-jazz',
    'control-plane',
    'dimensionality',
    'power-of-ten',
    'primary-colors',
    'simplicity-and-elegance',
    'static-memory-allocation',
    'zero-dependencies',
] as const);

type Look = (casts: readonly Cast[], now: Watched) => void;
type Piece = Pick<Run, 'frame' | 'seconds' | 'step'>;

interface Seam {
    readonly time: number;
    readonly world: boolean;
}

interface Spot {
    readonly name: string;
    readonly point: number;
    readonly trace: Trace;
}

interface Watched {
    readonly clock: number;
    readonly since: number;
    readonly world: number;
}

const library = create_library();

mock.module('@/philosophy/engine/surface', () => ({ load_skin }));

afterAll(() => {
    mock.restore();
});

function create_spots(skin: Skin): readonly Spot[] {
    assert(skin.leads.length === skin.count, 'the numbers of lead bones and points differ');

    const parts = new Map<string, number[]>();

    for (const [point, name] of skin.leads.entries()) {
        if (SNAPS.some((snap) => name.startsWith(snap))) continue;

        const known = parts.get(name);

        if (known) known.push(point);
        else parts.set(name, [point]);
    }

    return [...parts].flatMap(([name, points]) => {
        const one = find_farthest(skin, points, at(points, 0));

        return [one, find_farthest(skin, points, one)].map((point): Spot => ({
            name,
            point,
            trace: create_trace(),
        }));
    });
}

function find_farthest(skin: Skin, points: readonly number[], from: number): number {
    assert(skin.count > 0, 'the skin has no points');
    assert(points.length > 0, 'the bone has no points');
    assert(points.includes(from), 'the start point is not in the list of points');

    const start = read_rest(skin, from);
    const fars = points.map((point) => distance(read_rest(skin, point), start));

    return at(points, fars.indexOf(Math.max(...fars)));
}

function read_rest({ count, places }: Skin, point: number): Vector {
    assert(places.length === count * 3, 'the number of coordinates is not 3 per point');
    assert(point < count, 'the point index is out of range');

    const [x = 0, y = 0, z = 0] = Array.from({ length: 3 }, (_, axis) => places[point * 3 + axis]);

    return [x, y, z];
}

function go(scene: Scene, now: Watched, run: Piece, look: Look): Watched {
    assert(scene.stills.length > run.step, 'the step index is out of range');
    assert(now.since >= 0, 'the elapsed time is negative');
    assert(typeof look === 'function', 'the look callback is not a function');

    let seen = now;

    play_run(scene, { ...run, since: now.since, started: now.since }, (picture, since) => {
        seen = { clock: picture.clock, since, world: picture.time };
        look(picture.casts, seen);
    });

    return seen;
}

function list_seams(cues: readonly Cue[]): readonly Seam[] {
    assert(cues.length > 0, 'the list of cues is empty');

    return cues
        .filter(({ kind }) => kind === 'music')
        .flatMap(({ clock, every, from }) => (every > 0 ? [from, from + every] : [from]).map(
            (time): Seam => ({ time, world: clock === 'world' }),
        ))
        .filter(({ time }) => time > NEAR)
        .sort((one, other) => one.time - other.time);
}

async function load_skins(source: Library, page: string) {
    assert(source !== null, 'the library is null');
    assert(page.length > 0, 'the page id is empty');

    const load = source.load.bind(source);
    const skins = new Map<CastLayout, Skin>();

    const spy = spyOn(source, 'load').mockImplementation(async (layout, address) => {
        skins.set(layout, await load_skin(layout, address));

        return load(layout, address);
    });
    const scene = await load_scene(page, source);
    spy.mockRestore();

    return { scene, skins };
}

describe.each(PAGES)('the page %s', (page) => {
    test.each(STEPS)('the casts do not jump when music starts or loops, step %d', async (step) => {
        const [{ scene, skins }, { sheet }] = await Promise.all([
            load_skins(library, page),
            load_program(page),
        ]);
        const spots = new Map<Cast, readonly Spot[]>();
        const leaps: string[] = [];
        let now: Watched = { clock: 0, since: 0, world: 0 };

        for (const { time, world: is_world } of list_seams(at(sheet, step))) {
            for (let turn = 0; turn < TURNS_MOST; turn += 1) {
                if ((is_world ? now.world : now.clock) > time - NEAR) break;

                now = go(scene, now, { frame: COARSE, seconds: COARSE * 1.5, step }, skip);
            }

            let frames = 0;

            now = go(scene, now, { frame: FINE, seconds: NEAR * 2, step }, (casts, { clock }) => {
                frames += 1;

                for (const cast of casts) {
                    const skin = skins.get(cast.layout);
                    assert(skin !== undefined, 'the cast has no skin');

                    const known = spots.get(cast) ?? create_spots(skin);
                    spots.set(cast, known);

                    for (const { name, point, trace } of known) {
                        const leap = find_leap(trace, read_point(cast, skin, point));

                        if (frames < SETTLED) continue;
                        if (leap < SUDDEN) continue;

                        leaps.push(`${name} by ${leap.toFixed(2)} at ${clock.toFixed(2)}`);
                    }
                }
            });
        }

        expect(leaps).toEqual([]);
    }, LONG);
});
