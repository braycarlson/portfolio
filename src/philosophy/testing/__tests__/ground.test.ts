import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import type { Moment, Sprite } from '../engine/moment';
import { find_film, find_thing, SHEETS, type SheetName } from '../engine/sheets';
import { FIELD } from '../engine/stage';
import { create_view } from '../engine/view';
import { GROUND_HIGH, LEAN_MOST, type Now, type Scene } from '../engine/watch';
import { SCENE as integration } from '../scenes/integration';
import { SCENES } from './all';
import { is_drawn, read_pages } from './pages';

const BESIDE = 4;
const DOWN = Object.freeze(['half-0', 'front-0'].map((name) => find_thing('bridge', name)));
const GAP = 2;
const LAGS = 8;
const NARROW = 5;
const OFF_MOST = 6;
const PARTY = Object.freeze(['angela', 'ellie', 'mamas'] as const);
const PAGES = await read_pages([...PARTY, 'bridge', 'props', 'town']);
const PIERS = Object.freeze(['pier-left', 'pier-right'].map((name) => find_thing('props', name)));
const ROWS = Object.freeze(Object.entries(SCENES).map(([id, scene]) => ({ id, scene })));
const SHAPES = Object.freeze([0.4, 0.46, 0.55, 0.75, 1, 1.6, 2.4]);
const SOLE = 2;
const TICK = 0.2;
const WATCHED = 24;

const GAITS: readonly Gait[] = Object.freeze(PARTY.flatMap((sheet) => (
    Object.entries(SHEETS[sheet].films)
        .filter(([name, { stride }]) => stride > 0 && name !== 'pounce')
        .map(([name]) => ({ name, sheet }))
)));

const SEATS: readonly Seat[] = Object.freeze([
    { aspect: 1.6, left: 0 },
    { aspect: 0.46, left: 0 },
]);

interface Gait {
    readonly name: string;
    readonly sheet: SheetName;
}

type Seat = Pick<Now, 'aspect' | 'left'>;

function carries(thing: Sprite, foot: Vector, eye: Vector): boolean {
    assert(thing.sheet in PAGES, 'the sprite sheet was not read');
    assert(foot.every(Number.isFinite), 'the position of the foot is not finite');
    assert(eye[2] > foot[2], 'the eye is not in front of the foot');

    const { ahead = 0, flip = false, frame, lies = false, place, sheet, size = 1 } = thing;

    if (lies) return false;
    if (place[2] + ahead > foot[2]) return false;

    const share = (place[2] - eye[2]) / (foot[2] - eye[2]);
    const { cell, left, top } = at(SHEETS[sheet].frames, frame);
    const across = (eye[0] + (foot[0] - eye[0]) * share - place[0]) / size;
    const column = Math.floor((flip ? -across : across) - left);
    const row = Math.floor(top - (eye[1] + (foot[1] - eye[1]) * share - place[1]) / size);
    assert(cell[2] > 0, 'the width of the frame is not positive');

    return is_drawn(PAGES, sheet, frame, [column, row]);
}

function find_daring(moment: Moment): string[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');

    const { sprites, water } = moment;
    const [middle, half]: Pair = water?.canal ?? [0, 0];

    const raised = sprites
        .filter(({ frame, sheet }) => sheet === 'bridge' && !DOWN.includes(frame))
        .map(({ place }) => Math.sign(place[0] - middle));

    return sprites.filter(({ sheet }) => is_party(sheet)).flatMap((figure) => (
        find_feet(figure)
            .filter(([x]) => Math.abs(x - middle) < half && raised.includes(Math.sign(x - middle)))
            .map((foot) => `${figure.sheet} at ${foot.map(Math.round).join(', ')}`)
    ));
}

function find_edge(matrix: Float32Array): number {
    assert(matrix.length === 16, 'the view matrix does not have 16 elements');

    const edge = -(at(matrix, 13) + at(matrix, 15)) / (at(matrix, 9) + at(matrix, 11));
    assert(Number.isFinite(edge), 'the depth at the lower edge is not finite');

    return edge;
}

function find_feet(figure: Sprite): Vector[] {
    assert(figure.place.every(Number.isFinite), 'the position of the figure is not finite');
    assert(is_party(figure.sheet), 'the sprite is not one of the 3 characters');

    const { flip = false, frame, place, sheet } = figure;
    const runs: number[][] = [];

    for (const x of [...find_soles(sheet, frame)].toSorted((left, right) => left - right)) {
        const last = runs.at(-1) ?? [];
        const apart = x - (last.at(-1) ?? -Infinity);

        if (apart <= GAP) {
            last.push(x);
        } else {
            runs.push([x]);
        }
    }

    return runs.filter((run) => run.length >= NARROW).map((run): Vector => {
        const middle = (at(run, 0) + at(run, run.length - 1) + 1) / 2;

        return [place[0] + (flip ? -middle : middle), place[1], place[2]];
    });
}

function find_slide({ name, sheet }: Gait): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(name.length > 0, 'the film name is empty');

    const { frames, stride, travel } = find_film(sheet, name);
    const count = frames.length;
    const lag = Math.max(1, Math.round(count / LAGS));
    const soles = frames.map((frame) => find_soles(sheet, frame));
    const ways = travel ?? frames.map((_, index) => index * stride / count);

    const fits = Array.from({ length: OFF_MOST * 2 + 1 }, (_, off) => (
        soles.reduce((sum, sole, index) => {
            const next = index + lag;
            const way = at(ways, next % count) + Math.floor(next / count) * stride;
            const shift = Math.round(way - at(ways, index)) + off - OFF_MOST;
            const other = at(soles, next % count);

            return sum + [...sole].filter((x) => other.has(x - shift)).length;
        }, 0)
    ));

    const best = Math.max(...fits);
    assert(best > 0, 'the best overlap of the soles is not positive');

    return fits.indexOf(best) - OFF_MOST;
}

function find_soles(sheet: SheetName, frame: number): Set<number> {
    assert(sheet in PAGES, 'the sprite sheet was not read');
    assert(frame >= 0, 'the frame index is negative');

    const { cell: [, , wide], left, top } = at(SHEETS[sheet].frames, frame);
    const columns = Array.from({ length: wide }, (_, column) => column);

    return new Set(columns.filter((column) => (
        Array.from({ length: SOLE }, (_, up) => top - 1 - up)
            .some((row) => is_drawn(PAGES, sheet, frame, [column, row]))
    )).map((column) => Math.round(left + column)));
}

function find_unsupported(moment: Moment, { aspect, left }: Seat): string[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(left >= 0, 'the share covered by the text is negative');

    const { eye } = create_view(moment.camera, { aspect, center: [left, 0], lean: [0, 0] });
    const [middle, half]: Pair = moment.water?.canal ?? [0, 0];

    const solid = [...moment.set, ...moment.sprites].filter(is_solid).filter(({ place }) => (
        place[2] >= moment.sharp
    ));

    return moment.sprites.filter(({ sheet }) => is_party(sheet)).flatMap((figure) => (
        find_feet(figure).flatMap((foot) => {
            const wet = Math.abs(foot[0] - middle) < half;
            const safe = !wet && foot[1] === 0;
            const floors = solid.filter((thing) => !wet || spans(thing));

            const [left_side, middle_side, right_side] = [-BESIDE, 0, BESIDE].map((side) => {
                const spot: Vector = [foot[0] + side, foot[1], foot[2]];

                return floors.some((thing) => carries(thing, spot, eye));
            });

            const carried = safe || middle_side || (left_side && right_side);

            return carried ? [] : [`${figure.sheet} at ${foot.map(Math.round).join(', ')}`];
        })
    ));
}

function is_party(sheet: SheetName): boolean {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');

    return PARTY.some((name) => name === sheet);
}

function is_solid(thing: Sprite): boolean {
    assert(thing.frame >= 0, 'the frame index is negative');
    assert(thing.sheet in SHEETS, 'the sprite sheet does not exist');

    return !thing.reflection && !is_party(thing.sheet) && thing.sheet in PAGES;
}

function spans({ frame, sheet }: Sprite): boolean {
    assert(frame >= 0, 'the frame index is negative');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');

    return sheet === 'bridge' || (sheet === 'props' && PIERS.includes(frame));
}

function* watch(scene: Scene, seat: Seat): Generator<Moment> {
    assert(scene.stills.length > 0, 'the scene has no steps');
    assert(seat.aspect > 0, 'the aspect ratio is not positive');

    for (const [step, lasts] of scene.lasts.entries()) {
        for (let clock = 0; clock < Math.min(lasts, WATCHED); clock += TICK) {
            yield scene.read({ ...seat, before: step, clock, step, time: clock });
        }
    }
}

describe.each([...GAITS])('$sheet in the film $name', (gait) => {
    test('the feet slide at most 1 pixel on the ground', () => {
        expect(Math.abs(find_slide(gait))).toBeLessThanOrEqual(1);
    });
});

describe('a raised half of the bridge', () => {
    test('no character stands on it', () => {
        for (const seat of SEATS) {
            for (const moment of watch(integration, seat)) {
                expect(find_daring(moment)).toEqual([]);
            }
        }
    });
});

describe.each(ROWS)('the scene $id', ({ scene }) => {
    test('the ground reaches the lower edge of the picture at each aspect ratio', () => {
        for (const aspect of SHAPES) {
            const seat = { aspect, center: [0, GROUND_HIGH], lean: [0, -LEAN_MOST[1]] } as const;

            const edges = Array.from(watch(scene, { aspect, left: 0 }), ({ camera }) => (
                find_edge(create_view(camera, seat).matrix)
            ));

            expect(Math.max(...edges)).toBeLessThan(FIELD[3]);
        }
    });

    test('each foot is on the ground or on a solid sprite', () => {
        for (const seat of SEATS) {
            for (const moment of watch(scene, seat)) {
                expect(find_unsupported(moment, seat)).toEqual([]);
            }
        }
    });
});
