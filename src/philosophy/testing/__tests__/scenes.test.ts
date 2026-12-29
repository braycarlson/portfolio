import { describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import type { Moment, Sprite } from '../engine/moment';
import { SHEETS, type SheetName } from '../engine/sheets';
import { find_need } from '../engine/strips';
import { create_view } from '../engine/view';
import type { Now, Scene } from '../engine/watch';
import { SCENES } from './all';
import { find_figures, is_face } from './figures';

const BODIES = Object.freeze({ angela: 14, beetle: 12, ellie: 28, mamas: 28 });
const BUGS = Object.freeze(find_bugs());
const CATCH_SECONDS = 0.35;
const CUT: Pair = Object.freeze([0.02, 0.95] as const);
const DEEP = Object.freeze({ beetle: 9, body: 11 });
const DRAWN_BY_BEETLES: readonly string[] = Object.freeze(['concurrency', 'properties']);
const FOLDER = path.join(import.meta.dir, '../scenes');
const FRAME = 1 / 30;
const LAMPS_MOST = 8;
const LATER = 2;
const PARTY = Object.freeze(['angela', 'ellie', 'mamas'] as const);
const ROWS = Object.freeze(Object.entries(SCENES).map(([id, scene]) => ({ id, scene })));

const SCREENS: readonly Seat[] = Object.freeze([
    { aspect: 1.6, left: 0 },
    { aspect: 4 / 3, left: 0 },
    { aspect: 2.16, left: 0.45 },
    { aspect: 0.75, left: 0 },
    { aspect: 0.46, left: 0 },
]);

const SEATS: readonly Seat[] = Object.freeze([
    { aspect: 2.35, left: 0.45 },
    { aspect: 16 / 9, left: 0 },
    { aspect: 0.46, left: 0 },
]);

const SPEED_MOST = 320;
const TOUCH = 8;
const WATCHED = 30;

interface Body {
    readonly name: keyof typeof BODIES;
    readonly place: Sprite['place'];
}

type Seat = Pick<Now, 'aspect' | 'left'>;

function collect(moment: Moment): number[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');

    const { beams, contacts, halos, lamps, sprites, trails } = moment;

    return [
        ...beams.flatMap(({ place, tall, wide }) => [...place, tall, wide]),
        ...contacts.flatMap(({ place, share, wide }) => [...place, share, wide]),
        ...halos.flatMap(({ place, power, size, tint }) => [...place, power, size, ...tint]),
        ...lamps.flatMap(({ place, reach, tint }) => [...place, reach, ...tint]),
        ...sprites.flatMap(({ glow = 0, lit = 1, place, size = 1 }) => [...place, glow, lit, size]),
        ...trails.flatMap(({ points, power, wide }) => [...points.flat(), power, wide]),
    ];
}

function find_actor(moment: Moment, sheet: SheetName): number {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');

    const found = find_figures(moment.sprites, sheet);
    expect(found).toHaveLength(1);

    return at(found, 0).place[0];
}

function find_bodies(moment: Moment): Body[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(BUGS.length > 0, 'the list of beetle frames is empty');

    return moment.sprites.filter((sprite) => !is_face(sprite)).flatMap((sprite): Body[] => {
        const { frame, place, sheet } = sprite;

        if (sheet === 'angela') return [{ name: 'angela', place }];
        if (sheet === 'ellie') return [{ name: 'ellie', place }];
        if (sheet === 'mamas') return [{ name: 'mamas', place }];
        if (sheet !== 'common') return [];

        return BUGS.includes(frame) ? [{ name: 'beetle', place }] : [];
    });
}

function find_bugs(): number[] {
    const shells = ['mite-', 'plum-', 'teal-'];
    const names = Object.entries(SHEETS.common.names);
    const bugs = names.filter(([name]) => shells.some((shell) => name.startsWith(shell)));
    assert(bugs.length > shells.length, 'there are not more beetle frames than shells');

    return bugs.map(([, frame]) => frame);
}

function find_cut(moment: Moment, before: Moment, screen: Seat): SheetName[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(before.sprites.length > 0, 'the previous list of sprites is empty');
    assert(screen.aspect > 0, 'the aspect ratio is not positive');

    return PARTY.filter((name) => {
        const spot = find_actor(moment, name) - moment.camera.focus[0];
        const last = find_actor(before, name) - before.camera.focus[0];
        const share = find_shown(moment, name, screen);

        return Math.abs(spot - last) < 0.01 && share > CUT[0] && share < CUT[1];
    });
}

function find_shown(moment: Moment, sheet: SheetName, { aspect, left }: Seat): number {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(left >= 0, 'the share covered by the text is negative');

    const { matrix } = create_view(moment.camera, { aspect, center: [left, 0], lean: [0, 0] });
    const sprite = at(find_figures(moment.sprites, sheet), 0);
    const frame = at(SHEETS[sheet].frames, sprite.frame);
    const [x, , z] = sprite.place;

    const [from, to] = [x + frame.left, x + frame.left + frame.cell[2]].map((side) => {
        const across = at(matrix, 0) * side + at(matrix, 8) * z + at(matrix, 12);
        const ahead = at(matrix, 3) * side + at(matrix, 11) * z + at(matrix, 15);

        return across / ahead;
    }) as [number, number];

    const share = (Math.min(to, 1) - Math.max(from, 2 * left - 1)) / (to - from);
    assert(share <= 1, 'the visible share is greater than 1');

    return share;
}

function find_touches(moment: Moment): string[] {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');

    const bodies = find_bodies(moment);
    assert(bodies.length >= PARTY.length, 'there are fewer bodies than characters');

    return bodies.flatMap((one, index) => bodies.slice(index + 1).flatMap((other) => {
        const names = [one.name, other.name];
        const deep = names.includes('beetle') ? DEEP.beetle : DEEP.body;
        const room = BODIES[one.name] + BODIES[other.name] - TOUCH;
        const [x, y, z] = one.place.map((value, axis) => Math.abs(value - at(other.place, axis)));
        const apart = at([x], 0) >= room || at([y], 0) > 12 || at([z], 0) >= deep;

        return apart || one.name === other.name ? [] : [names.toSorted().join(' and ')];
    }));
}

function list_missing({ set, sprites }: Moment, strips: ReadonlySet<number>): string[] {
    assert(set.length > 0, 'the set has no sprites');
    assert(sprites.length > 0, 'the list of sprites is empty');
    assert(strips.size > 0, 'the set of strips is empty');

    return [...set, ...sprites]
        .filter(({ frame, sheet }) => !strips.has(at(SHEETS[sheet].frames, frame).strip))
        .map(({ frame, sheet }) => `${sheet} ${frame}`);
}

function* run(scene: Scene, step: number, seat: Seat, round: number): Generator<Moment> {
    assert(step < scene.stills.length, 'the step index is out of range');
    assert(round >= 0, 'the round index is negative');
    assert(seat.aspect > 0, 'the aspect ratio is not positive');

    const seconds = Math.min(at(scene.lasts, step), WATCHED);

    for (let clock = 0; clock < seconds; clock += FRAME) {
        yield scene.read({ ...seat, before: step, clock, step, time: clock + seconds * round });
    }
}

test('SCENES contains exactly the files of the scenes folder', () => {
    const files = readdirSync(FOLDER).filter((name) => name !== 'index.ts');
    const names = files.map((name) => name.slice(0, -'.ts'.length).split('_').join('-'));
    expect(names.toSorted()).toEqual(Object.keys(SCENES).toSorted());
});

describe.each(ROWS)('the scene $id', ({ id, scene }) => {
    const steps = scene.stills.map((_, step) => step);

    test('has as many steps as its page', () => {
        const page = PAGES.find((other) => other.id === id);
        expect(page?.steps).toHaveLength(scene.stills.length);
        expect(scene.lasts).toHaveLength(scene.stills.length);
    });

    test('the still time of each step is less than the step duration', () => {
        for (const [step, still] of scene.stills.entries()) {
            expect(still).toBeLessThan(at(scene.lasts, step));
        }
    });

    test('shows the 3 characters in each frame without jumps', () => {
        for (const step of steps) {
            for (const seat of SEATS) {
                const last = new Map<SheetName, number>();

                for (const moment of run(scene, step, seat, 0)) {
                    for (const sheet of PARTY) {
                        const x = find_actor(moment, sheet);
                        const moved = Math.abs(x - (last.get(sheet) ?? x));
                        expect(moved).toBeLessThan(SPEED_MOST * FRAME);
                        last.set(sheet, x);
                    }
                }
            }
        }
    });

    test('no standing character is cut off by the edge of a screen', () => {
        for (const step of steps) {
            for (const screen of SCREENS) {
                let before: Moment | null = null;

                for (const moment of run(scene, step, screen, 0)) {
                    if (before !== null) expect(find_cut(moment, before, screen)).toEqual([]);

                    before = moment;
                }
            }
        }
    });

    test('the characters do not walk through each other or through beetles', () => {
        for (const step of steps) {
            for (const seat of SEATS) {
                const seconds = new Map<string, number>();

                for (const moment of run(scene, step, seat, 0)) {
                    for (const names of find_touches(moment)) {
                        seconds.set(names, (seconds.get(names) ?? 0) + FRAME);
                    }
                }

                for (const [names, long] of seconds) {
                    const most = names.includes('beetle') ? CATCH_SECONDS : 0;
                    expect(long > most ? `${names} in step ${step}` : '').toBe('');
                }
            }
        }
    });

    test('a repeated step has finite values and no jumps', () => {
        for (const step of steps) {
            const last = new Map<SheetName, number>();

            for (const moment of run(scene, step, at(SEATS, 1), LATER)) {
                expect(collect(moment).every(Number.isFinite)).toBeTrue();

                for (const sheet of PARTY) {
                    const x = find_actor(moment, sheet);
                    const moved = Math.abs(x - (last.get(sheet) ?? x));
                    expect(moved).toBeLessThan(SPEED_MOST * FRAME);
                    last.set(sheet, x);
                }
            }
        }
    });

    test('only the trails of beetles are dashed', () => {
        const trails = steps.flatMap((step) => (
            [...run(scene, step, at(SEATS, 1), 0)].flatMap(({ trails: lines }) => lines)
        ));

        const by_beetles = DRAWN_BY_BEETLES.includes(id);
        expect(trails.length > 0 || !by_beetles).toBeTrue();
        expect(trails.every(({ dashed = false }) => dashed === by_beetles)).toBeTrue();
    });

    test('all values are finite and there are at most 8 lamps', () => {
        for (const step of steps) {
            for (const moment of run(scene, step, at(SEATS, 1), 0)) {
                expect(collect(moment).every(Number.isFinite)).toBeTrue();
                expect(moment.lamps.length).toBeLessThanOrEqual(LAMPS_MOST);
            }
        }
    });

    test('find_need returns the area and the strips of all drawn sprites', () => {
        const need = find_need(id);
        const strips = new Set(need.strips);
        expect(need.area).toBe(scene.area);

        for (const step of steps) {
            for (const [round, seat] of SEATS.entries()) {
                for (const moment of run(scene, step, seat, round * LATER)) {
                    expect(list_missing(moment, strips)).toEqual([]);
                }
            }
        }
    });
});
