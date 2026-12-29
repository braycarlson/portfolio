import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';
import { gesture, plan_gestures, type Gesture } from '../cast/gestures';
import { find_film, SHEETS } from '../engine/sheets';
import type { Now } from '../engine/watch';
import { read_glow } from './pages';

const FILMS = Object.freeze([
    'cheer',
    'crouch',
    'point',
    'raise',
    'sit',
    'startle',
    'think',
    'throw',
    'wave',
    'write',
] as const);

const EDGE = 1e-3;
const GLOW = await read_glow('angela');
const GLOW_REACH = 3;
const GLOW_SHARE = 0.5;
const PLACE: Vector = Object.freeze([-120, 0, 14] as const);
const PLANS = 400;
const ROOM = 60;

interface Turn extends Gesture {
    readonly ends: number;
}

function add_seconds(film: Gesture['film'], part: string): number {
    assert(film in SHEETS.angela.films, 'the film does not exist');
    assert(part.length > 0, 'the part name is empty');

    const { parts, seconds } = find_film('angela', film);
    const [from = 0, to = 0] = parts?.[part] ?? [];
    let sum = 0;

    for (let picture = from; picture < to; picture += 1) sum += at(seconds, picture);

    assert(sum >= 0, 'the duration of the part is negative');

    return sum;
}

function draw_turns(seed: number): Turn[] {
    assert(seed >= 0, 'the seed is negative');
    assert(seed < PLANS, 'the seed is out of range');

    const random = create_random(seed);
    let free = 0;

    return Array.from({ length: Math.floor(random() * 5) }, (): Turn => {
        const film = at(FILMS, Math.floor(random() * FILMS.length));
        const holds = 0.2 + random() * 5;
        const since = random() < 0.2 ? free : free + 0.1 + random() * 4;
        const rises = since > 0 ? add_seconds(film, 'rise') : 0;
        free = since + rises + holds + add_seconds(film, 'fall');

        return { ends: free, film, holds, since };
    });
}

function find_glow(frame: number, [x, y]: readonly [number, number]): number {
    assert(frame >= 0, 'the frame index is negative');
    assert(Number.isFinite(x + y), 'the position in the frame is not finite');

    const { cell: [left, up], left: across, page, top } = at(SHEETS.angela.frames, frame);
    const { shares, wide } = at(GLOW, page);
    const column = Math.floor((left + x - across) / 2);
    const row = Math.floor((up + top - y) / 2);
    const steps = Array.from({ length: GLOW_REACH * 2 + 1 }, (_, step) => step - GLOW_REACH);

    const near = steps.flatMap((down) => (
        steps.map((along) => shares[(row + down) * wide + column + along] ?? 0)
    ));

    const share = Math.max(...near) / 255;
    assert(share <= 1, 'the share is greater than 1');

    return share;
}

function look(turns: readonly Turn[], clock: number): string {
    assert(clock >= 0, 'the step time is negative');
    assert(turns.every(({ ends, since }) => ends > since), 'a gesture duration is not positive');

    return turns.find(({ ends, since }) => clock >= since && clock < ends)?.film ?? 'stand';
}

function watch(clock: number): Now {
    assert(clock >= 0, 'the step time is negative');
    assert(clock < ROOM, 'the step time is out of range');

    return { aspect: 1.6, before: 0, clock, left: 0, step: 0, time: clock + 7 };
}

describe('the gestures of Angela', () => {
    test('gesture returns the planned film at each time', () => {
        const wrong: unknown[] = [];

        for (let seed = 0; seed < PLANS; seed += 1) {
            const turns = draw_turns(seed);
            const script = plan_gestures(turns);

            const clocks = turns.flatMap(({ ends, since }) => [
                Math.max(since - EDGE, 0),
                since + EDGE,
                (since + ends) / 2,
                ends - EDGE,
                ends + EDGE,
            ]);

            for (const clock of [0, ...clocks]) {
                const { film, place } = gesture(script, watch(clock), PLACE);
                const expected = look(turns, clock);

                if (film !== expected) wrong.push({ clock, expected, film, seed });
                if (place !== PLACE) wrong.push({ clock, place, seed });
            }
        }

        expect(wrong).toEqual([]);
    });

    test('plan_gestures throws if 2 gestures overlap or a duration is 0', () => {
        const [first, second] = [
            { film: 'raise', holds: 2, since: 1 },
            { film: 'point', holds: 1, since: 2.5 },
        ] as const;

        expect(() => plan_gestures([first, second])).toThrow('the previous gesture');
        expect(() => plan_gestures([{ ...first, holds: 0 }])).toThrow('held part is not positive');
    });

    test('the lamp position is inside the glow of the lantern in all frames', () => {
        const films = Object.entries(SHEETS.angela.films);

        const dark = films.flatMap(([name, { frames, lamp = [] }]) => (
            frames.flatMap((frame, picture) => {
                const spot = at(lamp, picture);
                const share = find_glow(frame, [at(spot, 0), at(spot, 1)]);

                return share < GLOW_SHARE ? [{ name, picture, share }] : [];
            })
        ));

        expect(dark).toEqual([]);
        expect(find_glow(0, [0, 200])).toBeLessThan(GLOW_SHARE);
    });
});
