import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random, type Random } from '@/philosophy/engine/random';
import { at, type Pair } from '@/philosophy/engine/vector';
import { find_strike, MOVES } from '../cast/moves';
import { count_seconds, find_picture, find_span, play } from '../engine/actors';
import {
    find_passage,
    perform,
    write_script,
    type Beat,
    type Script,
} from '../engine/script';
import { find_film, SHEETS } from '../engine/sheets';

const CATS = Object.freeze(['ellie', 'mamas'] as const);
const CLOSE = 1e-6;

const FOLLOWING = Object.freeze([
    ['pounce', 'lurk', 'wiggle', 'leap'],
    ['lie', 'lie_down', 'loaf', 'get_up'],
    ['wary', 'notice', 'alarm'],
] as const);

const FRAME = 1 / 60;
const GAITS = Object.freeze(['gallop', 'trot', 'walk'] as const);
const LANDS_MOST = 4;
const LEAP_MOST = 300;
const LINK = 'link';
const RESTS = Object.freeze(['lie', 'pounce', 'rub', 'sit', 'stand', 'stretch', 'wash'] as const);
const RESTS_OFF = 10;
const SCRIPTS = 300;
const SHOWN_MOST = 12;
const SLIP_MOST = 1.5;
const TICK = 1 / 120;

interface Watched {
    readonly beat: Beat;
    readonly clocks: readonly number[];
    readonly index: number;
}

function list_moves(): (readonly [(typeof CATS)[number], Pick<Beat, 'film' | 'part'>])[] {
    const moves = CATS.flatMap((sheet) => (
        Object.values(MOVES)
            .filter(({ film }) => film in SHEETS[sheet].films)
            .map((move) => [sheet, move] as const)
    ));

    assert(moves.length > Object.keys(MOVES).length, 'the list of moves is too short');

    return moves;
}

function draw_script(seed: number): Script {
    assert(seed >= 0, 'the seed is negative');

    const random = create_random(seed);
    let x = (random() - 0.5) * 800;
    const from: Pair = [x, random() * 40];

    const beats = Array.from({ length: 1 + Math.floor(random() * 8) }, (): Beat => {
        if (random() < 0.5) {
            x += 20 + random() * 300;

            return { film: pick(GAITS, random), rate: 0.7 + random(), to: [x, random() * 40] };
        }

        const beat = { film: pick(RESTS, random), rate: 0.7 + random() };
        x += SHEETS.ellie.films[beat.film]?.stride ?? 0;

        return beat;
    });

    return write_script('ellie', from, [...beats, { film: 'stand', seconds: 2 }]);
}

function list_runs({ beats, starts }: Script): Watched[] {
    assert(beats.length > 0, 'the script has no beats');
    assert(starts.length > beats.length, 'the script has no end time');

    return beats.flatMap((beat, index) => {
        const [from, to] = [at(starts, index), at(starts, index + 1)];
        const count = Math.floor((to - from) / TICK);
        const clocks = Array.from({ length: count }, (_, step) => from + (step + 0.001) * TICK);

        return beat.to ? [{ beat, clocks, index }] : [];
    });
}

function find_shown(script: Script, name: string, from: number): number {
    assert(script.starts.includes(from), 'the time is not the start of a beat');
    assert(name.length > 0, 'the film name is empty');
    assert(from >= 0, 'the start time is negative');

    for (let tick = 0; tick < SHOWN_MOST; tick += 1) {
        const time = from + CLOSE + tick * TICK;
        assert(time > from, 'the time is not after the start time');

        if (perform(script, time).film === name) return time;
    }

    throw new Error(`${name} is not shown in time`);
}

function measure_feet(feet: readonly (readonly number[])[]): number {
    assert(feet.length > 0, 'the list of feet is empty');
    assert(feet.every((foot) => foot.length > 1), 'a foot has fewer than 2 values');

    const ends = feet.flatMap((foot) => [at(foot, 0) - at(foot, 1), at(foot, 0) + at(foot, 1)]);

    const wide = Math.max(...ends) - Math.min(...ends);
    assert(wide > 0, 'the width of the feet is not positive');

    return wide;
}

function pick(names: readonly string[], random: Random): string {
    assert(names.length > 0, 'the list of names is empty');
    assert(typeof random === 'function', 'the random source is not a function');

    return at(names, Math.floor(random() * names.length));
}

describe('a script', () => {
    test('the animal moves without jumps between frames', () => {
        for (let seed = 0; seed < SCRIPTS; seed += 1) {
            const script = draw_script(seed);
            const end = at(script.starts, script.beats.length);
            let [x, , z] = perform(script, 0).place;

            for (let clock = FRAME; clock < end + 1; clock += FRAME) {
                const { place } = perform(script, clock);
                const moved = Math.hypot(place[0] - x, place[2] - z);
                expect(moved).toBeLessThan(LEAP_MOST * FRAME * 2);
                [x, , z] = place;
            }
        }
    });

    test('each beat starts at the end position of the previous beat', () => {
        for (let seed = 0; seed < SCRIPTS; seed += 1) {
            const script = draw_script(seed);

            for (const [index, start] of script.starts.slice(0, -1).entries()) {
                const { film: name } = at(script.beats, index);
                const { film, place } = perform(script, start + 1e-9);
                const { film: last } = perform(script, at(script.starts, index + 1) - 1e-9);
                expect([name, LINK]).toContain(film);
                expect(last).toBe(name);
                expect(place[0]).toBeCloseTo(at(script.places, index)[0], 3);
                expect(place[2]).toBeCloseTo(at(script.places, index)[1], 3);
            }
        }
    });

    test('a complete pounce has the distance and duration of the film', () => {
        const { seconds, stride } = find_film('ellie', 'pounce');

        const script = write_script('ellie', [0, 0], [
            MOVES.lurk,
            MOVES.wiggle,
            MOVES.leap,
            { film: 'stand', seconds: 1 },
        ]);

        expect(at(script.places, 3)[0]).toBeCloseTo(stride, 6);
        expect(at(script.starts, 3)).toBeCloseTo(seconds.reduce((sum, one) => sum + one, 0), 6);
    });

    test('find_strike returns the time when the paws land', () => {
        for (const sheet of CATS) {
            const { stride } = find_film(sheet, 'pounce');
            const script = write_script(sheet, [0, 0], [MOVES.lurk, MOVES.leap, MOVES.stand]);
            const strike = find_strike(script);

            const [before, struck] = [strike - 0.15, strike].map((clock) => (
                perform(script, clock).place[0]
            ));

            expect(at([struck], 0)!).toBeGreaterThan(stride - LANDS_MOST);
            expect(at([before], 0)!).toBeLessThan(stride - LANDS_MOST * 3);
        }
    });

    test('the parts of each move exist and consecutive parts are contiguous', () => {
        for (const [sheet, { film: name, part }] of list_moves()) {
            const film = find_film(sheet, name);
            const [from, to] = find_span(film, part);
            expect(from).toBeGreaterThanOrEqual(0);
            expect(to).toBeGreaterThan(from);
            expect(to).toBeLessThanOrEqual(film.frames.length);
        }

        for (const sheet of CATS) {
            for (const [name, ...parts] of FOLLOWING) {
                const film = find_film(sheet, name);
                const spans = parts.map((part) => find_span(film, part));

                for (const [index, [from]] of spans.slice(1).entries()) {
                    expect(from).toBe(at(spans, index)[1]);
                }
            }
        }
    });

    test('the animal moves at the speed of the film in the middle of a run', () => {
        for (const film of GAITS) {
            const drawn = find_film('ellie', film);
            const speed = drawn.stride / count_seconds(drawn, [0, drawn.seconds.length]);

            const script = write_script('ellie', [-100, 0], [
                { film: 'stand', seconds: 1 },
                { film, to: [500, 0] },
                { film: 'stand', seconds: 1 },
            ]);

            const middle = (at(script.starts, 1) + at(script.starts, 2)) / 2;
            const [from, to] = [middle, middle + 0.1].map((clock) => perform(script, clock).place);
            expect((at([to], 0)![0] - at([from], 0)![0]) / 0.1).toBeCloseTo(speed, 6);
        }
    });

    test('a run accelerates and slows down without exceeding the speed of the film', () => {
        for (let seed = 0; seed < SCRIPTS; seed += 1) {
            const script = draw_script(seed);

            for (const { beat, clocks, index } of list_runs(script)) {
                const film = find_film('ellie', beat.film);
                const length = count_seconds(film, [0, film.seconds.length]);
                const most = film.stride / length * (beat.rate ?? 1);
                const [before, after] = [script.beats[index - 1], script.beats[index + 1]];

                const speeds = clocks.slice(1).map((clock, step) => {
                    const { place } = perform(script, clock);
                    const last = perform(script, at(clocks, step)).place;

                    return Math.hypot(place[0] - last[0], place[2] - last[2]) / TICK;
                });

                expect(Math.max(...speeds)).toBeLessThan(most * 1.001);

                const rested = before !== undefined && !before.to;
                expect(at(speeds, 0)).toBeLessThan(most * (rested ? 0.1 : 1.001));
                expect(at(speeds.slice(-1), 0)).toBeLessThan(most * (after?.to ? 1.001 : 0.1));
            }
        }
    });

    test('a paw slips at most 1.5 pixels per stance', () => {
        for (let seed = 0; seed < SCRIPTS; seed += 1) {
            const script = draw_script(seed);

            for (const { beat, clocks: all, index } of list_runs(script)) {
                const film = find_film('ellie', beat.film);
                const length = count_seconds(film, [0, film.seconds.length]);
                const from = at(script.places, index);
                const clocks = all.filter((clock) => perform(script, clock).film === beat.film);
                const begin = perform(script, at(clocks, 0));

                for (const clock of clocks) {
                    const { clock: shown, place } = perform(script, clock);
                    const way = Math.hypot(place[0] - from[0], place[2] - from[1]);
                    const start = Math.hypot(begin.place[0] - from[0], begin.place[2] - from[1]);
                    const drawn = (shown - begin.clock) / length * film.stride;
                    const stances = (way - start) / (film.stride / 2);
                    const slipped = Math.abs(drawn - (way - start));
                    expect(slipped).toBeLessThanOrEqual(stances * SLIP_MOST + CLOSE);
                }
            }
        }
    });

    test('the animal moves less than 2 pixels while the transition frames are shown', () => {
        const steps = Array.from({ length: SCRIPTS }, (_, seed) => {
            const script = draw_script(seed);

            return list_runs(script).flatMap(({ beat, clocks, index }) => {
                const [x, z] = at(script.places, index);

                return clocks
                    .map((clock) => perform(script, clock))
                    .filter(({ film }) => film !== beat.film)
                    .map(({ place }) => Math.hypot(place[0] - x, place[2] - z));
            });
        }).flat();

        expect(steps.length).toBeGreaterThan(SCRIPTS);
        expect(Math.max(...steps)).toBeLessThan(2);
    });

    test('the frame height during a crouch is less than in the last frame of the run', () => {
        for (const cat of CATS) {
            for (const film of GAITS) {
                const script = write_script(cat, [0, 0], [
                    { film, to: [400, 0] },
                    MOVES.lurk,
                    { film: 'stand', seconds: 1 },
                ]);

                const stop = at(script.starts, 1);
                const count = Math.floor((at(script.starts, 2) - stop) / TICK);
                const clocks = Array.from({ length: count }, (_, step) => stop + step * TICK);

                const [last, ...low] = [stop - CLOSE, ...clocks].map((clock) => {
                    const { sprite: { frame } } = play(perform(script, clock));

                    return at(SHEETS[cat].frames, frame).cell[3];
                });

                expect(low.length).toBeGreaterThan(LANDS_MOST);
                expect(Math.max(...low)).toBeLessThan(last ?? 0);
            }
        }
    });

    test('find_passage returns the time when a position is passed', () => {
        for (let seed = 0; seed < SCRIPTS; seed += 1) {
            const script = draw_script(seed);

            for (const { index } of list_runs(script)) {
                const [from, to] = [at(script.places, index)[0], at(script.places, index + 1)[0]];

                for (const share of [0, 0.03, 0.4, 0.97, 1]) {
                    const x = from + (to - from) * share;
                    expect(perform(script, find_passage(script, x)).place[0]).toBeCloseTo(x, 5);
                }
            }
        }
    });

    test('a run ends with the feet close together', () => {
        for (const [sheet, name] of [
            ['angela', 'walk'],
            ['ellie', 'trot'],
            ['ellie', 'walk'],
            ['mamas', 'trot'],
            ['mamas', 'walk'],
        ] as const) {
            const film = find_film(sheet, name);
            const { feet = [] } = film;
            const count = film.frames.length;
            const length = count_seconds(film, [0, count]);
            const wides = feet.map(measure_feet);
            const narrow = mix(Math.min(...wides), Math.max(...wides), 0.35);

            for (let long = 90; long < 400; long += 7) {
                const script = write_script(sheet, [0, 0], [
                    { film: name, to: [long, 0] },
                    { film: 'stand', seconds: 1 },
                ]);

                const { clock } = perform(script, at(script.starts, 1) - CLOSE);
                const picture = find_picture(film, clock % length, [0, count], true);
                expect(at(wides, picture)).toBeLessThan(narrow);
            }
        }
    });

    test('a run starts and stops close to a rest frame of the film', () => {
        for (const [sheet, name] of [['ellie', 'trot'], ['mamas', 'walk']] as const) {
            const film = find_film(sheet, name);
            const length = count_seconds(film, [0, film.frames.length]);

            const rests = (film.rest ?? []).map((picture) => (
                count_seconds(film, [0, picture]) + at(film.seconds, picture) / 2
            ));

            for (let steps = 3; steps < 9; steps += 0.13) {
                const script = write_script(sheet, [0, 0], [
                    { film: 'stand', seconds: 1 },
                    { film: name, to: [steps * film.stride, 0] },
                    { film: 'stand', seconds: 1 },
                ]);

                const start = find_shown(script, name, at(script.starts, 1));

                for (const time of [start, at(script.starts, 2) - CLOSE]) {
                    const { clock, film: shown } = perform(script, time);
                    expect(shown).toBe(name);

                    const aways = rests.map((rest) => {
                        const away = (clock - rest + length) % length;

                        return Math.min(away, length - away);
                    });

                    expect(Math.min(...aways)).toBeLessThanOrEqual(length / RESTS_OFF);
                }
            }
        }
    });
});
