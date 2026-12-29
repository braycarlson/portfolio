import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { find_look, type Look } from '../cast/gestures';
import type { Sprite } from '../engine/moment';
import { SHEETS, type Film } from '../engine/sheets';
import type { Now, Scene } from '../engine/watch';
import { SCENES } from './all';
import { is_face } from './figures';
import { is_drawn, read_pages } from './pages';

const { faces: FACES, films: FILMS, frames: FRAMES } = SHEETS.angela;
const LOOKS = Object.freeze(['awe', 'glad', 'laugh', 'low', 'worry'] as const);
const PAGES = await read_pages(['angela']);
const ROWS = Object.freeze(Object.entries(SCENES).map(([id, scene]) => ({ id, scene })));
const TICK = 0.1;
const WATCHED = 26;

const HEADS = Object.freeze(Object.entries(FILMS)
    .filter(([, { faces = [] }]) => faces.some((head) => head.length > 0))
    .map(([name, film]) => ({ film, name })));

const REDS: ReadonlySet<string> = new Set(
    (['common', 'storm'] as const).flatMap((sheet) => Object.entries(SHEETS[sheet].names)
        .filter(([name]) => name.startsWith('lantern-') && name.includes('-red'))
        .map(([, frame]) => `${sheet} ${frame}`)),
);

function find_loose(film: Film, look: string): number {
    assert(look in FACES, 'the look does not exist');
    assert(film.frames.length > 0, 'the film has no frames');

    let loose = 0;

    for (const [index, head] of (film.faces ?? []).entries()) {
        const face = head.length > 0 ? at(at([FACES[look]], 0) ?? [], at(head, 2)) : -1;

        if (face < 0) continue;

        const { cell: [, , wide, tall], left, top } = at(FRAMES, face);
        const body = at(film.frames, index);
        const under = at(FRAMES, body);
        const across = left + at(head, 0) - under.left;
        const down = under.top - top - at(head, 1);

        for (let spot = 0; spot < wide * tall; spot += 1) {
            const [column, row] = [spot % wide, Math.floor(spot / wide)];

            if (!is_drawn(PAGES, 'angela', face, [column, row])) continue;
            if (!is_drawn(PAGES, 'angela', body, [column + across, row + down])) loose += 1;
        }
    }

    assert(loose >= 0, 'the number of loose pixels is negative');

    return loose;
}

function find_shown(sprites: readonly Sprite[]): string {
    assert(sprites.length > 0, 'the list of sprites is empty');
    assert(LOOKS.length > 0, 'the list of looks is empty');

    const face = sprites.find(is_face);

    if (!face) return 'calm';
    return LOOKS.find((look) => FACES[look]?.includes(face.frame)) ?? 'blink';
}

function has_red(sprites: readonly Sprite[]): boolean {
    assert(sprites.length > 0, 'the list of sprites is empty');
    assert(REDS.size > 0, 'the set of red lantern frames is empty');

    return sprites.some(({ frame, sheet }) => REDS.has(`${sheet} ${frame}`));
}

function* watch(scene: Scene): Generator<readonly Sprite[]> {
    assert(scene.stills.length > 0, 'the scene has no steps');
    assert(TICK > 0, 'the time step is not positive');

    for (const [step, lasts] of scene.lasts.entries()) {
        for (let clock = 0; clock < Math.min(lasts, WATCHED); clock += TICK) {
            const now: Now = { aspect: 1.6, before: step, clock, left: 0, step, time: clock };
            yield scene.read(now).sprites;
        }
    }
}

describe.each(HEADS)('the head of Angela in the film $name', ({ film }) => {
    test.each([...LOOKS, 'half', 'shut'])('the look %s is inside the drawn head', (look) => {
        expect(find_loose(film, look)).toBe(0);
    });
});

describe('find_look', () => {
    const looks: readonly Look[] = [{ look: 'low', since: 1 }, { look: 'calm', since: 3 }];

    test('returns a blink before each new look', () => {
        const seen = [0, 0.99, 1.01, 1.08, 1.16, 1.3, 2.9, 3.01, 3.08, 3.16, 3.3];

        expect(seen.map((clock) => find_look(looks, clock))).toEqual([
            '',
            '',
            'half',
            'shut',
            'half',
            'low',
            'low',
            'half',
            'shut',
            'half',
            '',
        ]);
    });

    test('returns a look that starts at 0 without a blink', () => {
        expect(find_look([{ look: 'worry', since: 0 }], 0)).toBe('worry');
        expect(find_look([{ look: 'worry', since: 0 }], 0.05)).toBe('worry');
    });
});

describe.each(ROWS)('Angela in the scene $id', ({ scene }) => {
    test('does not smile while the scene has a red lantern', () => {
        const smiles = [...watch(scene)].filter((sprites) => (
            has_red(sprites) && ['glad', 'laugh'].includes(find_shown(sprites))
        ));

        expect(smiles).toHaveLength(0);
    });
});

test('the reflection of Angela has the same face', () => {
    const seen = ROWS.flatMap(({ scene }) => [...watch(scene)]);

    const pairs = seen.map((sprites) => {
        const faces = sprites.filter(is_face);
        const above = faces.filter(({ reflection }) => !reflection).map(({ frame }) => frame);
        const below = faces.filter(({ reflection }) => reflection).map(({ frame }) => frame);

        return { above, below };
    });

    expect(pairs.some(({ above }) => above.length > 0)).toBe(true);
    expect(pairs.filter(({ above, below }) => above[0] !== below[0])).toHaveLength(0);
});

test('each look appears in at least one scene', () => {
    const seen = new Set(ROWS.flatMap(({ scene }) => [...watch(scene)].map(find_shown)));

    expect([...seen].toSorted()).toEqual([...LOOKS, 'blink', 'calm'].toSorted());
});
