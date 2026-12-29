import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { burst } from '../cast/beetles';
import { find_height } from '../cast/garlands';
import { find_string, stand_gate } from '../cast/gates';
import { flare, hang, OUT } from '../cast/lanterns';
import { find_arrival, flash, hang_print, mark_gap } from '../cast/photographs';
import { stand_post } from '../cast/posts';
import { find_thing, SHEETS } from '../engine/sheets';
import { create_view } from '../engine/view';
import { CAMERA, LINE } from '../sets/studio';
import { open_view, plant_woods } from '../sets/woods';

const CLEAR = 4000;
const FRAME = 1 / 60;
const FRONT = 264;
const HANGS = 214;
const WARM = Object.freeze({ color: 'warm', share: 1 } as const);

const VIEW = create_view(
    { focus: [0, 0, 0], tall: 450 },
    { aspect: 1.6, center: [0, 0], lean: [0, 0] },
);

function project(x: number, z: number): Pair {
    assert(Number.isFinite(x), 'the x coordinate is not finite');
    assert(Number.isFinite(z), 'the z coordinate is not finite');

    const [across, along, ahead] = [0, 1, 3].map((row) => (
        at(VIEW.matrix, row) * x + at(VIEW.matrix, 8 + row) * z + at(VIEW.matrix, 12 + row)
    )) as [number, number, number];

    return [across / ahead * 360, along / ahead * 225];
}

function read_string(rung: number): number {
    assert(Number.isFinite(rung), 'the time since the bells rang is not finite');

    const { sprites = [] } = stand_gate({ light: WARM, rung, string: 'on', x: 50 }, 0);
    const { frame } = at(sprites, sprites.length - 1);
    assert(frame < SHEETS.common.frames.length, 'the frame index is out of range');

    return frame;
}

describe('a string across the path', () => {
    test('find_string returns a position on the drawn string', () => {
        for (let x = -280; x <= 300; x += 20) {
            const sprites = stand_gate({ light: WARM, string: 'on', x }, 0).sprites ?? [];
            const [peg_x, , peg_z] = at(sprites, sprites.length - 1).place;
            const [post_x, , post_z] = at(sprites, 0).place;
            const [string_x, string_z] = find_string(x);
            const peg = project(peg_x, peg_z);
            const shaft = project(post_x - 8, post_z);
            const spot = project(string_x, string_z);
            const share = (spot[1] - peg[1]) / (shaft[1] - peg[1]);
            expect(share).toBeGreaterThan(0);
            expect(share).toBeLessThan(1);
            expect(Math.abs(peg[0] + (shaft[0] - peg[0]) * share - spot[0])).toBeLessThan(1.5);
        }
    });

    test('moves when it is touched and is still after 3 seconds', () => {
        const calm = find_thing('common', 'wire-0');
        expect(read_string(-1)).toBe(calm);
        expect(read_string(0)).not.toBe(calm);
        expect(read_string(3)).toBe(calm);
    });

    test('shows the frame wire-off when the string is off', () => {
        const sprites = stand_gate({ light: WARM, string: 'off', x: 50 }, 0).sprites ?? [];
        expect(at(sprites, sprites.length - 1).frame).toBe(find_thing('common', 'wire-off'));
    });
});

describe('stand_post', () => {
    test('hangs the lantern below the hook and above the ground', () => {
        const { lamps = [], sprites = [] } = stand_post([100, 0, -60], WARM, 0);
        const [post, lantern] = [at(sprites, 0), at(sprites, 1)];
        const [hook, paper] = [post, lantern].map(({ frame }) => at(SHEETS.common.frames, frame));
        expect(lantern.place[0]).toBeGreaterThan(post.place[0] + (hook?.left ?? 0));
        expect(lantern.place[0]).toBeLessThan(post.place[0] - (hook?.left ?? 0));
        expect(lantern.place[1]).toBeLessThan(hook?.top ?? 0);
        expect(lantern.place[1]).toBeGreaterThan(paper?.cell[3] ?? Infinity);
        expect(lamps).toHaveLength(1);
    });
});

describe('a photograph', () => {
    test('moves from the camera to its position on the line', () => {
        const top = at(SHEETS.props.frames, find_thing('props', 'camera')).cell[3];
        const arrival = find_arrival(HANGS);
        let last: Pair | null = null;

        for (let since = 0; since < arrival + 1; since += FRAME) {
            const { sprites = [] } = hang_print({ print: 'print-two', since, x: HANGS });

            if (sprites.length === 0) continue;

            const [x, y] = at(sprites, 0).place;

            if (last === null) {
                expect(y).toBeLessThan(top);
                expect(x).toBe(CAMERA[0]);
            } else {
                expect(Math.hypot(x - last[0], y - last[1])).toBeLessThan(4);
            }

            last = [x, y];
        }

        expect(last?.[0]).toBe(HANGS);
        expect(last?.[1]).toBeCloseTo(find_height(LINE, HANGS), -0.5);
    });

    test('the flash fades and is over after 1 second', () => {
        expect(flash(-0.1)).toEqual({});
        expect(flash(1)).toEqual({});
        let last = Infinity;

        for (let since = 0; since < 0.6; since += FRAME) {
            const power = at(flash(since).halos ?? [], 0).power;
            expect(power).toBeLessThan(last);
            last = power;
        }
    });

    test('the red ring shows the frames from ring-0 to ring-5 in order', () => {
        const pictures = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 9].map((since) => (
            at(mark_gap(HANGS, since).sprites ?? [], 0).frame
        ));

        expect(mark_gap(HANGS, -1)).toEqual({});
        expect(pictures).toEqual(pictures.toSorted((left, right) => left - right));
        expect(at(pictures, 0)).toBe(find_thing('props', 'ring-0'));
        expect(at(pictures, 7)).toBe(find_thing('props', 'ring-5'));
    });
});

describe('a light', () => {
    test('is off before the start and has a share of 1 at the end', () => {
        expect(flare('warm', -1)).toEqual(OUT);
        expect(flare('red', 9)).toEqual({ color: 'red', share: 1 });

        for (let since = 0; since < 3; since += FRAME) {
            expect(flare('warm', since).share).toBeGreaterThanOrEqual(0);
            expect(flare('warm', since).share).toBeLessThan(1.5);
        }
    });

    test('has no halos and no lamps when it is off', () => {
        const { halos, lamps } = hang({ ...OUT, kind: 'oval', place: [0, 90, 0], time: 3 });
        expect(halos ?? []).toHaveLength(0);
        expect(lamps ?? []).toHaveLength(0);
    });
});

describe('burst', () => {
    test('the sparks are above the ground and fade out', () => {
        expect(burst([20, 0, 5], -1)).toEqual({});
        expect(burst([20, 0, 5], 1)).toEqual({});
        let last = Infinity;

        for (let since = 0; since < 0.9; since += FRAME) {
            const { halos = [] } = burst([20, 0, 5], since);
            const power = halos.reduce((sum, halo) => sum + halo.power, 0);
            expect(halos.every(({ place }) => place[1] > 0)).toBeTrue();
            expect(power).toBeLessThan(last);
            last = power;
        }
    });
});

describe('open_view', () => {
    const plants = plant_woods(71, CLEAR);
    const seen = open_view(plants, [-200, 300]);

    test('removes the plants in front between the 2 sides', () => {
        const front = seen.filter(({ place: [x, , z] }) => z >= FRONT && x > -200 && x < 300);
        expect(front).toHaveLength(0);
    });

    test('does not remove other plants', () => {
        const gone = plants.filter((plant) => !seen.includes(plant));
        expect(gone.length).toBeGreaterThan(0);
        expect(gone.length + seen.length).toBe(plants.length);

        for (const { place: [x, , z] } of gone) {
            expect(z).toBeGreaterThanOrEqual(FRONT);
            expect(Math.abs(x - 50)).toBeLessThanOrEqual(250);
        }
    });
});
