import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { carry } from '../cast/party';
import type { Moment, Mood } from '../engine/moment';
import { DUSK, GLOW, mix_moods, MORNING, NIGHT, STORM, SUNSET } from '../engine/moods';
import { compose } from '../engine/parts';
import { find_thing, SHEETS } from '../engine/sheets';
import { PERIOD, wrap } from '../engine/wrap';
import { HARBOR, sail } from '../sets/harbor';
import { SCENES } from './all';
import { is_drawn, read_glow, read_pages } from './pages';

const CLOSE = 1e-6;
const FASTEST = 10;
const GLASS = await read_glow('angela');
const PAGES = await read_pages(['angela']);
const REACH = 8;
const STEP = 0.25;

const BOATS: readonly number[] = Object.freeze(
    ['boat-blue', 'boat-red', 'boat-yellow'].map((name) => find_thing('town', name)),
);

function count_warm(frame: number, lamp: readonly number[]): number {
    assert(frame >= 0, 'the frame index is negative');
    assert(lamp.length === 2, 'the lamp position does not have 2 coordinates');

    const { cell: [x, y], left, page, top } = at(SHEETS.angela.frames, frame);
    const { shares, wide } = at(GLASS, page);
    const middle = [Math.round(at(lamp, 0) - left), Math.round(top - at(lamp, 1))] as const;
    const steps = Array.from({ length: REACH * 2 + 1 }, (_, step) => step - REACH);

    const spots = steps.flatMap((down) => (
        steps.map((along) => [middle[0] + along, middle[1] + down] as const)
    ));

    const warm = spots.filter((spot) => {
        if (!is_drawn(PAGES, 'angela', frame, spot)) return false;

        const row = Math.floor((y + spot[1]) / 2);

        return at(shares, row * wide + Math.floor((x + spot[0]) / 2)) === 0;
    });

    return warm.length;
}

function find_boats({ sprites }: Moment): number[] {
    assert(sprites.length > 0, 'the list of sprites is empty');

    const boats = sprites.filter(({ frame, sheet }) => sheet === 'town' && BOATS.includes(frame));
    assert(boats.length > 0, 'the list of boats is empty');

    return boats.map(({ place }) => place[0]);
}

function find_glow(moment: Moment): number {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');

    const angela = moment.sprites.filter(({ glow, sheet }) => sheet === 'angela' && glow);
    assert(angela.length === 1, 'there is not exactly 1 sprite of Angela with a glow');

    return at(angela, 0).glow ?? 0;
}

function show(mood: Mood): Moment {
    assert(mood.exposure > 0, 'the exposure is not positive');
    assert(HARBOR.length > 0, 'the harbor set has no sprites');

    return compose({
        area: 'town',
        camera: { focus: [0, 0, 0], tall: 500 },
        mood,
        parts: [carry({ clock: 0, film: 'stand', place: [0, 0, 0] }, 1)],
        set: HARBOR,
        time: 1,
    });
}

describe('the lantern of Angela', () => {
    test('the glow channel covers all drawn pixels near the lamp in each frame', () => {
        for (const { frames, lamp } of Object.values(SHEETS.angela.films)) {
            assert(lamp !== undefined, 'the film has no lamp positions');
            const warm = frames.map((frame, picture) => count_warm(frame, at(lamp, picture)));

            expect(Math.max(...warm)).toBe(0);
        }
    });

    test('is off in the mood MORNING', () => {
        const moment = show(MORNING);

        expect(moment.halos).toHaveLength(0);
        expect(moment.lamps).toHaveLength(0);
        expect(find_glow(moment)).toBe(-1);
    });

    test('is on in the moods DUSK, GLOW, NIGHT, STORM and SUNSET', () => {
        for (const mood of [DUSK, GLOW, NIGHT, STORM, SUNSET]) {
            const moment = show(mood);

            expect(moment.halos).toHaveLength(1);
            expect(moment.lamps).toHaveLength(1);
            expect(find_glow(moment)).toBeGreaterThan(0.8);
        }
    });

    test('the glow does not decrease from morning to sunset', () => {
        const glows = Array.from({ length: 21 }, (_, index) => (
            find_glow(show(mix_moods(MORNING, SUNSET, index / 20)))
        ));

        expect(glows).toEqual(glows.toSorted((left, right) => left - right));
    });

    test('is off in each step of the integration scene', () => {
        const scene = SCENES.integration;
        assert(scene !== undefined, 'the scene is missing');

        for (const step of [0, 1, 2]) {
            const now = { aspect: 1.78, before: step, clock: 4, left: 0, step, time: 4 };

            expect(find_glow(scene.read(now))).toBe(-1);
        }
    });
});

describe('the boats', () => {
    test('drift less than 10 units per second relative to the street', () => {
        const scene = SCENES['end-to-end'];
        assert(scene !== undefined, 'the scene is missing');

        for (let clock = 1; clock < 5; clock += STEP) {
            const [from, to] = [clock, clock + STEP].map((now) => (
                scene.read({ aspect: 1.78, before: 0, clock: now, left: 0, step: 0, time: now })
            ));
            assert(from !== undefined, 'the first moment is missing');
            assert(to !== undefined, 'the second moment is missing');

            const places = find_boats(from);

            for (const [index, x] of find_boats(to).entries()) {
                const moved = x + to.way - at(places, index) - from.way;
                const drift = wrap(moved + PERIOD / 2, PERIOD) - PERIOD / 2;

                expect(Math.abs(drift)).toBeLessThan(FASTEST * STEP);
            }
        }
    });

    test('are at the same positions after a distance of one period', () => {
        const [here, there] = [sail(3), sail(3, 0, PERIOD)].map(({ sprites = [] }) => sprites);
        assert(here !== undefined, 'the sprites at the start are missing');
        assert(there !== undefined, 'the sprites after one period are missing');

        for (const [index, { place }] of there.entries()) {
            expect(Math.abs(place[0] - at(here, index).place[0])).toBeLessThan(CLOSE);
        }
    });
});
