import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { count_seconds, find_span, play } from '../engine/actors';
import { perform, write_script, type Script } from '../engine/script';
import { find_film } from '../engine/sheets';

const CATS = Object.freeze(['ellie', 'mamas'] as const);
const CLOSE = 1e-6;
const GAITS = Object.freeze(['carry', 'gallop', 'trot'] as const);
const LINK = 'link';
const LINK_LONGEST = 0.1;
const STOPS = Object.freeze([0, 1]);
const WAYS = Object.freeze([140, 175, 210, 245, 280, 420, 640]);

type Cat = (typeof CATS)[number];
type Gait = (typeof GAITS)[number];

function find_drawn(cat: Cat, name: string): Map<number, number> {
    assert(CATS.includes(cat), 'this is no cat');
    assert(name.length > 0, 'a change has a name');

    const film = find_film(cat, LINK);

    const drawn = new Map(STOPS.flatMap((stop) => {
        const part = `${name}_${stop}`;

        if (!(part in (film.parts ?? {}))) return [];

        const span = find_span(film, part);

        return [[at(film.frames, span[0]), count_seconds(film, span)] as const];
    }));

    assert(drawn.size > 0, 'nothing is drawn for this change');

    return drawn;
}

function find_picture_at(script: Script, clock: number): number {
    assert(script.beats.length > 0, 'the script is empty');
    assert(clock >= 0, 'the script has not begun');

    const { sprite: { frame } } = play(perform(script, clock));
    assert(frame >= 0, 'nothing is shown');

    return frame;
}

function write_run(cat: Cat, film: Gait, way: number): Script {
    assert(CATS.includes(cat), 'this is no cat');
    assert(GAITS.includes(film), 'nobody runs like this');
    assert(way > 0, 'nobody goes anywhere');

    return write_script(cat, [0, 0], [
        { film: 'stand', seconds: 1 },
        { film, to: [way, 0] },
        { film: 'stand', seconds: 1 },
    ]);
}

describe('the pictures between standing and running', () => {
    for (const cat of CATS) {
        test(`show ${cat} as she sets off and as she stops`, () => {
            for (const gait of GAITS) {
                const [off, stop] = [`to_${gait}`, `from_${gait}`].map((name) => (
                    find_drawn(cat, name)
                ));

                for (const way of WAYS) {
                    const script = write_run(cat, gait, way);

                    for (const [index, drawn] of [at([off], 0)!, at([stop], 0)!].entries()) {
                        const start = at(script.starts, index + 1);
                        const shown = find_picture_at(script, start + CLOSE);
                        const lasts = drawn.get(shown) ?? 0;
                        expect([...drawn.keys()]).toContain(shown);
                        expect(lasts).toBeLessThan(LINK_LONGEST);
                        expect(find_picture_at(script, start + lasts - CLOSE)).toBe(shown);
                        expect([...drawn.keys()]).not.toContain(
                            find_picture_at(script, start + lasts + CLOSE),
                        );
                    }
                }
            }
        });

        test(`take no time and no way from the scene for ${cat}`, () => {
            for (const gait of GAITS) {
                for (const way of WAYS) {
                    const { places, starts } = write_run(cat, gait, way);
                    expect(at(starts, 1)).toBeCloseTo(1, 6);
                    expect(at(starts, 3) - at(starts, 2)).toBeCloseTo(1, 6);
                    expect(at(places, 3)).toEqual([way, 0]);
                }
            }
        });
    }
});
