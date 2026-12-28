import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { Crowd, type Layer } from '../engine/crowd';
import type { Copies, Gpu } from '../engine/gpu';
import type { Moment, Sprite } from '../engine/moment';
import { SHEETS } from '../engine/sheets';
import { DISTANCE } from '../engine/view';
import type { Scene } from '../engine/watch';
import { PERIOD } from '../engine/wrap';
import { SCENES } from './all';
import { find_figures } from './figures';

const NUMBERS = 16;
const PARTY = Object.freeze(['angela', 'ellie', 'mamas'] as const);
const REACH: Pair = Object.freeze([-900, 1100] as const);
const ROUNDS = Object.freeze([-3, -2, -1, 0, 1, 2, 3]);
const ROWS = Object.freeze(Object.entries(SCENES).map(([id, scene]) => ({ id, scene })));
const WAYS = Object.freeze([0, 731, 1999.5, 4096]);

type Drawn = readonly number[];

class FakeGpu {
    public readonly gl = { 'isContextLost': is_lost };

    public create_copies(most: number, parts: number): Pick<Copies, 'most' | 'values'> {
        assert(most > 0, 'there is at least one copy');
        assert(parts > 0, 'a copy has at least one part');

        return { most, values: new Float32Array(most * parts * 4) };
    }

    public send_copies({ most }: Copies, count: number): void {
        assert(count >= 0, 'the copies are counted');
        assert(count <= most, 'there are too many copies');
    }
}

function count_names(drawn: readonly Drawn[]): Map<string, number> {
    assert(drawn.length > 0, 'nothing is drawn');
    assert(drawn.every((one) => one.every(Number.isFinite)), 'something is drawn nowhere');

    const counts = new Map<string, number>();

    for (const one of drawn) {
        const name = one.map((value) => value.toFixed(2)).join(' ');
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }

    return counts;
}

function create_crowd(): Crowd {
    const crowd = new Crowd(new FakeGpu() as unknown as Gpu);
    assert(crowd.far.count === 0, 'something is there before the scene');
    assert(crowd.near.count === 0, 'somebody is there before the scene');

    return crowd;
}

function find_visible({ set, way }: Moment, [left, right]: Pair): Drawn[] {
    assert(set.length > 0, 'the scene has no place');
    assert(left < right, 'the picture has no width');
    assert(way >= 0, 'they walked backwards');

    return set.flatMap((sprite) => {
        const far = 1 - (sprite.place[2] + (sprite.ahead ?? 0)) / DISTANCE;
        const near = way - (way % PERIOD);

        return ROUNDS.flatMap((round): Drawn[] => {
            const x = sprite.place[0] - way + near + round * PERIOD;

            return x > left * far && x < right * far ? [note(sprite, x)] : [];
        });
    });
}

function is_lost(): boolean {
    return false;
}

function note({ frame, place, sheet }: Sprite, x: number): Drawn {
    assert(frame >= 0, 'the drawings are counted from zero');
    assert(place.every(Number.isFinite), 'the thing stands nowhere');
    assert(Number.isFinite(x), 'the thing passes nowhere');
    assert(sheet in SHEETS, 'nothing is drawn on this sheet');

    const { cell, page } = at(SHEETS[sheet].frames, frame);

    return [x, place[1], place[2], cell[0], cell[1], page].map(Math.fround);
}

function read_layer({ copies, count }: Layer): Drawn[] {
    assert(count >= 0, 'the sprites are counted');
    assert(copies.values.length >= count * NUMBERS, 'the layer is cut off');

    return Array.from({ length: count }, (_, index) => {
        const start = index * NUMBERS;
        const [x, y, z, , left, top] = copies.values.subarray(start, start + 6);

        return [x, y, z, left, top, copies.values[start + 10]] as number[];
    });
}

function show(scene: Scene, way: number): Moment {
    assert(scene.stills.length > 0, 'the scene has no step');
    assert(way >= 0, 'they walked backwards');

    const clock = at(scene.stills, 0);
    const now = { aspect: 16 / 9, before: 0, clock, left: 0, step: 0, time: clock };

    return { ...scene.read(now), way };
}

describe.each(ROWS)('the layers of the scene $id', ({ scene }) => {
    test('hold everything that can be seen, once', () => {
        for (const way of WAYS) {
            const crowd = create_crowd();
            const moment = show(scene, way);
            crowd.gather(moment, REACH);

            const layers = [crowd.far, crowd.fore, crowd.near, crowd.roam];
            const counts = count_names(layers.flatMap(read_layer));
            const story = moment.sprites.map((sprite) => note(sprite, sprite.place[0]));
            const wanted = count_names([...find_visible(moment, REACH), ...story]);
            const found = [...wanted.keys()].map((name) => counts.get(name));
            expect(found).toEqual([...wanted.values()]);
        }
    });

    test('have the three in the sharp one, drawn from the back to the front', () => {
        const crowd = create_crowd();
        const moment = show(scene, 0);
        crowd.gather(moment, REACH);

        const near = read_layer(crowd.near);
        const depths = Array.from({ length: near.length }, (_, index) => {
            const start = index * NUMBERS;
            const mode = at(crowd.near.copies.values, start + 15);

            return at(crowd.near.copies.values, start + 2) + Math.max(-mode, 0);
        });

        expect(depths).toEqual(depths.toSorted((left, right) => left - right));

        for (const sheet of PARTY) {
            const actor = at(find_figures(moment.sprites, sheet), 0);
            expect(near).toContainEqual([...note(actor, actor.place[0])]);
        }
    });
});

test('a place that comes back with another focus is parted again', () => {
    const crowd = create_crowd();
    const moment = show(at(ROWS, 0).scene, 0);

    for (const sharp of [-100, -260, -100]) {
        crowd.gather({ ...moment, sharp }, REACH);

        const own = moment.set.filter(({ sheet }) => sheet === moment.area);
        const blurred = own.filter(({ place }) => place[2] < sharp).map(({ place }) => place[2]);
        const depths = new Set(read_layer(crowd.far).map((drawn) => at(drawn, 2)));
        expect(depths.size).toBeGreaterThan(0);
        expect([...depths].every((depth) => depth < sharp)).toBeTrue();
        expect(blurred.length).toBeGreaterThan(0);
    }
});
