import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../../content';
import { find_film } from '../../engine/sheets';
import { Observer } from '../../sound/observer';
import type { StrikeName } from '../../sound/strikes';
import { find_figures } from '../figures';
import { find_scene, find_times, list_moments, listen, type Listened } from './listen';

const AFTER_PRINT = 0.05;
const ARM = 80;
const ALIKE: ReadonlySet<StrikeName> = new Set<StrikeName>(['call', 'thunder']);
const EVEN = 0.02;
const JUMP_MOST = 0.4;
const LATE = 0.2;
const RATE = 60;
const RATES: readonly number[] = Object.freeze([24, 60, 144]);
const REACHES = 0.1;
const SLOW = 24;
const STANDS = 3;
const WALKS: readonly string[] = Object.freeze(['boundaries', 'end-to-end', 'start']);

const PURRS: readonly string[] = Object.freeze([
    'crouches down to pet her',
    'rubs her head against a bottle',
    'The bottle falls and breaks',
]);

const SLEEPS: readonly string[] = Object.freeze([
    'both asleep',
    'both cats have gone to sleep',
    'Ellie and Mamas sleep',
    'Ellie falls asleep',
    'lies down to doze',
    'Mamas dozes',
    'the sleeping cats',
]);

interface Row {
    readonly id: string;
    readonly step: number;
    readonly words: string;
    readonly heard: Readonly<Partial<Record<StrikeName, number>>>;
}

const ROWS: readonly Row[] = Object.freeze([
    {
        id: 'why',
        step: 2,
        words: 'Angela points at the drawing, and a lantern lights up',
        heard: { catch: 0, light: 1, red: 0 },
    },
    {
        id: 'unit',
        step: 1,
        words: 'Ellie pounces on it, it bursts into sparks and the lantern lights up',
        heard: { catch: 1, land: 1, leap: 1, light: 1, red: 0 },
    },
    {
        id: 'unit',
        step: 2,
        words: 'At every burrow a beetle bursts into sparks, and the lanterns light up one after',
        heard: { catch: 5, light: 5, red: 0 },
    },
    {
        id: 'unit',
        step: 3,
        words: 'The lanterns along the bank glow warm, except for one that glows red',
        heard: { catch: 0, light: 0, red: 1 },
    },
    {
        id: 'boundaries',
        step: 1,
        words: 'Ellie catches one, Mamas the other, and the lanterns at both ends light up',
        heard: { catch: 2, land: 2, leap: 2, light: 2, red: 0 },
    },
    {
        id: 'boundaries',
        step: 2,
        words: 'the lantern there turns red, and Mamas catches it',
        heard: { catch: 1, land: 1, leap: 1, red: 1 },
    },
    {
        id: 'assertions',
        step: 1,
        words: 'the bells ring, the lantern turns red',
        heard: { bells: 1, light: 0, red: 1 },
    },
    {
        id: 'assertions',
        step: 2,
        words: 'they go out behind it, until the last one turns red',
        heard: { bells: 0, out: 2, red: 1 },
    },
    {
        id: 'doubles',
        step: 1,
        words: 'the lantern lights up every time it reaches the end',
        heard: { catch: 0, light: 2, red: 0 },
    },
    {
        id: 'doubles',
        step: 3,
        words: 'every lantern they pass lights up',
        heard: { light: 2, red: 0 },
    },
    {
        id: 'snapshots',
        step: 1,
        words: 'The camera flashes, a print comes out at the top',
        heard: { red: 0, ring: 0, shutter: 1 },
    },
    {
        id: 'snapshots',
        step: 2,
        words: 'a red ring marks the gap, and the lantern turns red',
        heard: { red: 1, ring: 1, shutter: 1 },
    },
    {
        id: 'properties',
        step: 2,
        words: 'One of them is red and goes straight through its foot',
        heard: { red: 1 },
    },
    {
        id: 'properties',
        step: 3,
        words: 'The long red line gets shorter and straighter step by step',
        heard: { red: 0, trail: 5 },
    },
    {
        id: 'fuzzing',
        step: 1,
        words: 'two of the windows light up',
        heard: { flap: 7, paper: 7, red: 0, window: 2 },
    },
    {
        id: 'fuzzing',
        step: 2,
        words: 'With every scrap another window lights up',
        heard: { flap: 19, red: 0, window: 19 },
    },
    {
        id: 'fuzzing',
        step: 3,
        words: 'one window turns red, and all the others go dark',
        heard: { red: 1, window: 0 },
    },
    {
        id: 'models',
        step: 2,
        words: 'the one above turns red',
        heard: { light: 0, red: 1 },
    },
    {
        id: 'simulation',
        step: 3,
        words: 'A beetle flies into a wheel, the clock stops and the lanterns turn red',
        heard: { jam: 2, red: 2 },
    },
    {
        id: 'integration',
        step: 1,
        words: 'two halves, and each of them goes down and up on its own',
        heard: { red: 0, thud: 2 },
    },
    {
        id: 'integration',
        step: 2,
        words: 'The lantern between them is red',
        heard: { light: 0, red: 1, thud: 1 },
    },
    {
        id: 'integration',
        step: 3,
        words: 'The halves meet, the lantern turns warm',
        heard: { light: 1, red: 0 },
    },
    {
        id: 'smoke',
        step: 1,
        words: 'smoke rises from the chimneys and a lantern lights up under each gable',
        heard: { light: 5, red: 0, smoke: 5 },
    },
    {
        id: 'smoke',
        step: 2,
        words: 'Two chimneys smoke. The third one stays cold and its lantern is red',
        heard: { light: 2, red: 1, smoke: 2 },
    },
    {
        id: 'load',
        step: 1,
        words: 'One lantern turns red and then the others go out',
        heard: { light: 0, out: 5, red: 1 },
    },
    {
        id: 'faults',
        step: 1,
        words: 'blows the lanterns out until only the one in Angela’s hand still burns',
        heard: { gust: 5, light: 0, out: 6, red: 0 },
    },
    {
        id: 'faults',
        step: 2,
        words: 'The lanterns come back on from left to right',
        heard: { gust: 0, light: 6, out: 0, red: 0 },
    },
    {
        id: 'concurrency',
        step: 1,
        words: 'the lantern over the door turns red',
        heard: { red: 1 },
    },
    {
        id: 'concurrency',
        step: 2,
        words: 'Of the six lanterns above, two turn warm and four turn red',
        heard: { light: 2, red: 4 },
    },
    {
        id: 'performance',
        step: 1,
        words: 'a small flag shows how far she got in one swing',
        heard: { flag: 1, red: 0 },
    },
    {
        id: 'performance',
        step: 2,
        words: 'the lantern on the limit post turns red',
        heard: { flag: 1, light: 0, red: 1 },
    },
    {
        id: 'exploratory',
        step: 1,
        words: 'It rocks and moves closer to the edge',
        heard: { clink: 6, smash: 0 },
    },
    {
        id: 'exploratory',
        step: 2,
        words: 'The bottle falls and breaks',
        heard: { light: 1, red: 0, smash: 1 },
    },
    {
        id: 'coverage',
        step: 1,
        words: 'light draws a ring around it',
        heard: { trail: 1 },
    },
    {
        id: 'mutation',
        step: 2,
        words: 'Every lantern still glows warm',
        heard: { catch: 0, light: 0, red: 0 },
    },
    {
        id: 'mutation',
        step: 3,
        words: 'This time Mamas is awake and catches it, and Angela cheers',
        heard: { catch: 1, jump: 2, land: 1, leap: 1, touchdown: 2 },
    },
    {
        id: 'flaky',
        step: 1,
        words: 'One lantern in the row flickers between warm and red',
        heard: { light: 0, red: 1 },
    },
    {
        id: 'regression',
        step: 1,
        words: 'The lantern lights up and joins the row',
        heard: { catch: 1, light: 1, red: 0 },
    },
    {
        id: 'regression',
        step: 2,
        words: 'The lantern above it turns red at once',
        heard: { catch: 0, light: 0, red: 1 },
    },
    {
        id: 'types',
        step: 2,
        words: 'More bars rise between the old ones',
        heard: { opening: 0, stone: 1 },
    },
    {
        id: 'concurrency',
        step: 2,
        words: 'Angela writes each one down',
        heard: { 'lantern-down': 1, 'lantern-up': 1, 'notebook-open': 1, 'notebook-shut': 1 },
    },
    {
        id: 'end-to-end',
        step: 2,
        words: 'Angela crouches down to pet her',
        heard: { 'lantern-down': 1, 'lantern-up': 1, 'notebook-open': 0, 'sit': 0 },
    },
    {
        id: 'evening',
        step: 1,
        words: 'Angela waves it goodbye',
        heard: { 'lantern-down': 1, 'lantern-up': 0, 'notebook-open': 0, 'sit': 1, 'sleeve': 2 },
    },
    {
        id: 'evening',
        step: 2,
        words: 'Angela sits beside them with her eyes closed',
        heard: { 'lantern-down': 0, 'sit': 0, 'sleeve': 0 },
    },
    {
        id: 'exploratory',
        step: 2,
        words: 'Angela writes it down',
        heard: { 'lantern-down': 1, 'lantern-up': 0, 'notebook-open': 1, 'notebook-shut': 0 },
    },
    {
        id: 'faults',
        step: 1,
        words: 'and she holds it up',
        heard: { 'lantern-down': 0, 'lantern-raise': 2, 'sleeve': 0 },
    },
    {
        id: 'models',
        step: 2,
        words: 'Angela holds up her lantern',
        heard: { 'lantern-down': 0, 'lantern-raise': 2, 'sleeve': 0 },
    },
    {
        id: 'performance',
        step: 1,
        words: 'Angela takes notes',
        heard: { 'lantern-down': 0, 'notebook-open': 0, 'write': 1 },
    },
    {
        id: 'regression',
        step: 1,
        words: 'Angela writes down where it was',
        heard: { 'lantern-down': 1, 'lantern-up': 1, 'notebook-open': 1, 'notebook-shut': 1 },
    },
    {
        id: 'swarm',
        step: 2,
        words: 'Angela holds up her lantern to see',
        heard: { 'lantern-down': 0, 'lantern-raise': 2 },
    },
    {
        id: 'why',
        step: 2,
        words: 'Angela points at the drawing',
        heard: { 'lantern-raise': 0, 'sleeve': 2 },
    },
    {
        id: 'pipeline',
        step: 1,
        words: 'Seven lanterns light up one by one in front of a closed gate',
        heard: { jump: 2, light: 7, opening: 1, red: 0, stone: 1, touchdown: 2 },
    },
    {
        id: 'pipeline',
        step: 2,
        words: 'One of the seven lanterns glows red and the gate stays shut',
        heard: { light: 6, opening: 0, red: 1, stone: 0 },
    },
]);

function count_prints(id: string, step: number): readonly number[] {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');

    const scene = find_scene(id);

    return list_moments(id, step, RATE).map((now) => (
        scene.read(now).sprites.filter(({ lies, sheet }) => lies && sheet === 'common').length
    ));
}

function find_flame(id: string, step: number, clock: number): number | null {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');
    assert(Number.isFinite(clock), 'the step time is not finite');

    const nows = list_moments(id, step, RATE);
    const frame = Math.min(Math.max(Math.round(clock * RATE), 0), nows.length - 1);
    const { lamps, sprites } = find_scene(id).read(at(nows, frame));
    const [angela] = find_figures(sprites, 'angela');
    assert(angela !== undefined, 'the sprite of Angela is missing');

    const heights = lamps
        .filter(({ place: [x, y] }) => Math.abs(x - angela.place[0]) < ARM && y < ARM)
        .map(({ place }) => place[1]);

    return heights.length === 0 ? null : Math.min(...heights);
}

function find_gaps(times: readonly number[]): readonly number[] {
    assert(times.length > 1, 'there are fewer than 2 times');

    const gaps = times.slice(1).map((time, index) => time - at(times, index));
    assert(gaps.every((gap) => gap >= 0), 'a gap between 2 times is negative');

    return gaps;
}

function find_place(id: string, step: number, clock: number): number {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');
    assert(clock >= 0, 'the step time is negative');

    const now = at(list_moments(id, step, RATE), Math.round(clock * RATE));
    const [place] = find_figures(find_scene(id).read(now).sprites, 'angela');
    assert(place !== undefined, 'the sprite of Angela is missing');

    return place.place[0];
}

function read_picture(id: string, step: number): string {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');

    const page = PAGES.find((one) => one.id === id);
    assert(page !== undefined, `the page ${id} does not exist`);

    return at(page.steps, step).picture;
}

function read_purring({ flows }: Listened): readonly number[] {
    assert(flows.size > 0, 'the map of flows is empty');

    const levels = flows.get('purr') ?? [];
    assert(levels.length > 0, 'the list of purr levels is empty');

    return levels;
}

describe('the sounds of the described events', () => {
    for (const { heard, id, step, words } of ROWS) {
        test(`${id} ${step}: ${words}`, () => {
            const listened = RATES.map((rate) => listen(id, step - 1, rate));
            expect(read_picture(id, step - 1)).toContain(words);

            for (const [name, count] of Object.entries(heard)) {
                const times = listened.map((one) => find_times(one, name as StrikeName));
                const [slow = [], smooth = [], fast = []] = times;

                expect({ counts: times.map(({ length }) => length), name })
                    .toEqual({ counts: RATES.map(() => count), name });

                for (const [index, clock] of smooth.entries()) {
                    expect(Math.abs(at(slow, index) - clock)).toBeLessThan(LATE);
                    expect(Math.abs(at(fast, index) - clock)).toBeLessThan(LATE);
                }
            }
        });
    }

    test('the sounds of the lanterns are played from left to right', () => {
        const pans = listen('faults', 1, RATE).strikes
            .filter(({ name }) => name === 'light')
            .map(({ pan }) => pan);

        expect(pans).toEqual([...pans].sort((one, other) => one - other));
        expect(at(pans, 0)).toBeLessThan(0);
        expect(at(pans, 5)).toBeGreaterThan(0);
    });

    test('the 19 windows have different notes', () => {
        const notes = listen('fuzzing', 1, RATE).strikes
            .filter(({ name }) => name === 'window')
            .map(({ note }) => note);

        expect(new Set(notes).size).toBe(19);
    });

    test('the opening sound is after the last lantern sound and before the stone sound', () => {
        const listened = listen('pipeline', 0, RATE);
        const [opening = 0] = find_times(listened, 'opening');
        const [stone = 0] = find_times(listened, 'stone');

        expect(opening).toBeGreaterThan(Math.max(...find_times(listened, 'light')));
        expect(stone).toBeGreaterThan(opening);
    });
});

describe('the sounds of feet and paws', () => {
    test.each([...WALKS])('the gap between 2 steps is half a walk cycle in %s', (id) => {
        const step = id === 'boundaries' ? 1 : 0;
        const gaps = find_gaps(find_times(listen(id, step, RATE), 'step'));
        const walk = find_film('angela', 'walk').seconds.reduce((sum, one) => sum + one, 0);

        expect(gaps.length).toBeGreaterThan(3);

        for (const gap of gaps) expect(Math.abs(gap - walk / 2)).toBeLessThan(EVEN);
    });

    test('Angela moves half a stride between 2 steps', () => {
        const times = find_times(listen('boundaries', 1, RATE), 'step');
        const places = times.map((clock) => find_place('boundaries', 1, clock));
        const { seconds, stride } = find_film('angela', 'walk');
        const pace = stride / seconds.reduce((sum, one) => sum + one, 0);

        for (const way of find_gaps(places)) {
            expect(Math.abs(way - stride / 2)).toBeLessThan(pace * 2 / RATE);
        }
    });

    test('step-wood is played on the bridge and step on the quays', () => {
        const { strikes } = listen('integration', 2, RATE);
        const grounds = strikes
            .filter(({ name }) => ['step', 'step-wood'].includes(name))
            .map(({ name }) => name);

        expect(grounds).toEqual([
            'step',
            'step',
            'step-wood',
            'step-wood',
            'step-wood',
            'step-wood',
            'step-wood',
            'step',
            'step',
        ]);
    });

    test('each jump has a touchdown within 0.4 seconds', () => {
        for (const { id, steps } of PAGES) {
            for (const [step] of steps.entries()) {
                const listened = listen(id, step, SLOW);
                const jumps = find_times(listened, 'jump');
                const lands = find_times(listened, 'touchdown');
                expect({ count: lands.length, id }).toEqual({ count: jumps.length, id });

                for (const [index, jump] of jumps.entries()) {
                    expect(at(lands, index)).toBeGreaterThan(jump);
                    expect(at(lands, index)).toBeLessThan(jump + JUMP_MOST);
                }
            }
        }
    });

    test('paw-snow is played within 0.05 seconds of a new print', () => {
        const prints = count_prints('coverage', 1).flatMap((count, frame, counts) => (
            frame > 0 && count > at(counts, frame - 1) ? [frame / RATE] : []
        ));

        const paws = find_times(listen('coverage', 1, RATE), 'paw-snow')
            .filter((clock) => clock > at(prints, 0) && clock < at(prints, prints.length - 1));

        expect(Math.abs(paws.length - prints.length / 2)).toBeLessThan(2);

        for (const paw of paws) {
            const nearest = Math.min(...prints.map((print) => Math.abs(print - paw)));
            expect(nearest).toBeLessThan(AFTER_PRINT);
        }
    });

    test('paw-snow is played in exactly the steps with new prints', () => {
        for (const { id, steps } of PAGES) {
            for (const [step, { picture }] of steps.entries()) {
                const listened = listen(id, step, SLOW);
                const counts = count_prints(id, step);
                const snow = find_times(listened, 'paw-snow');
                const stone = find_times(listened, 'paw');

                const prints = counts.some((count, frame) => (
                    count > at(counts, Math.max(frame - 1, 0))
                ));

                expect({ id, step, treads: snow.length > 0 }).toEqual({ id, step, treads: prints });

                if (!prints) continue;

                expect(stone).toHaveLength(0);
                expect(id === 'coverage' || picture.includes('snow')).toBe(true);
            }
        }
    });
});

describe('the lantern and the notebook', () => {
    test('the lantern sounds when it is put down and when it is picked up', () => {
        const touches = PAGES.flatMap(({ id, steps }) => steps.flatMap((_, step) => {
            const listened = listen(id, step, RATE);

            return (['lantern-down', 'lantern-up'] as const).flatMap((name) => (
                find_times(listened, name).map((clock) => ({ clock, id, name, step }))
            ));
        }));

        const lit = touches.flatMap(({ clock, id, name, step }) => {
            const way = [-REACHES, 0, REACHES].map((passed) => (
                find_flame(id, step, clock + passed)
            ));

            return way.every((high) => high !== null) ? [{ id, name, way }] : [];
        });

        expect(touches).toHaveLength(8);
        expect(lit.map(({ id, name }) => `${id} ${name}`)).toEqual([
            'regression lantern-down',
            'regression lantern-up',
            'evening lantern-down',
        ]);

        for (const { name, way } of lit) {
            const [before, during, after] = way as [number, number, number];
            const [held, stood] = name === 'lantern-down' ? [before, during] : [during, before];
            expect(held).toBeGreaterThan(stood + 5);
            expect(name === 'lantern-down' ? after : before).toBeLessThan(stood + 2);
        }
    });

    test('the lantern is on the ground while the notebook is open', () => {
        for (const { id, steps } of PAGES) {
            for (const [step] of steps.entries()) {
                const listened = listen(id, step, SLOW);
                const downs = find_times(listened, 'lantern-down');
                const [opens, shuts, ups, writes] = [
                    find_times(listened, 'notebook-open'),
                    find_times(listened, 'notebook-shut'),
                    find_times(listened, 'lantern-up'),
                    find_times(listened, 'write'),
                ] as const;

                for (const [index, clock] of opens.entries()) {
                    expect(clock).toBeGreaterThan(at(downs, index));
                    expect(clock).toBeLessThanOrEqual(at(writes, 0));
                }

                for (const [index, clock] of shuts.entries()) {
                    expect(clock).toBeGreaterThan(at(writes, writes.length - 1));
                    expect(clock).toBeLessThan(at(ups, index));
                }
            }
        }
    });
});

describe('the continuous sounds', () => {
    test('rain and wind play in the storm and are silent after it', () => {
        const storm = listen('faults', 0, SLOW);
        const sun = listen('faults', 1, SLOW);

        for (const name of ['rain', 'wind'] as const) {
            expect(at(storm.flows.get(name) ?? [], SLOW)).toBeGreaterThan(0.3);
            expect(at(sun.flows.get(name) ?? [], SLOW * 5)).toBe(0);
        }

        expect(find_times(storm, 'thunder').length).toBeGreaterThan(0);
        expect(find_times(storm, 'call')).toHaveLength(0);
        expect(find_times(sun, 'thunder')).toHaveLength(0);
    });

    test('only cats that sleep, rub their heads or are petted purr', () => {
        for (const { id, steps } of PAGES) {
            for (const [step, { picture }] of steps.entries()) {
                const purring = read_purring(listen(id, step, SLOW));
                const name = `${id} ${step + 1}`;
                const petted = PURRS.some((words) => picture.includes(words));
                const sleeps = SLEEPS.some((words) => picture.includes(words));

                expect({ name, purrs: Math.max(...purring) > 0 })
                    .toEqual({ name, purrs: petted || sleeps });

                if (sleeps) expect(at(purring, purring.length - 1)).toBeGreaterThan(0.4);
                if (petted) expect(at(purring, purring.length - 1)).toBe(0);
            }
        }
    });

    test('the fire is heard only in the evening scene', () => {
        for (const { id, steps } of PAGES) {
            for (const [step] of steps.entries()) {
                const fire = listen(id, step, SLOW).flows.get('fire') ?? [];
                expect({ burns: at(fire, SLOW) > 0, id }).toEqual({ burns: id === 'evening', id });
            }
        }
    });
});

describe('Observer', () => {
    test('a still moment produces no strikes except bump, call and thunder', () => {
        for (const { id, steps } of PAGES) {
            const scene = find_scene(id);

            for (const [step] of steps.entries()) {
                const clock = at(scene.stills, step);
                const now = { aspect: 16 / 9, before: step, clock, left: 0, step, time: clock };
                const moment = scene.read(now);
                const observer = new Observer();

                const names = Array.from({ length: STANDS * SLOW }, (_, frame) => {
                    const passed = frame / SLOW;

                    return observer.follow(moment, {
                        ...now,
                        clock: clock + passed,
                        time: clock + passed,
                    }).strikes.map(({ name }) => name);
                }).flat().filter((name) => !ALIKE.has(name));

                const wedged = id === 'concurrency' && step === 0;
                const others = names.filter((name) => !wedged || name !== 'bump');
                expect({ id, others }).toEqual({ id, others: [] });
            }
        }
    });

    test.each(['fuzzing', 'pipeline', 'snapshots', 'unit'])('%s repeats the same strikes', (id) => {
        const scene = find_scene(id);
        const nows = list_moments(id, 0, SLOW);
        const observer = new Observer();
        const long = at(scene.lasts, 0);

        const rounds = [0, 1].map((round) => nows.flatMap((now) => (
            observer.follow(scene.read(now), { ...now, time: now.clock + round * long }).strikes
                .filter(({ name }) => !ALIKE.has(name))
                .map(({ level, name }) => ({ clock: now.clock, level: level.toFixed(6), name }))
        )));

        expect(at(rounds, 0).length).toBeGreaterThan(3);
        expect(rounds[1]).toEqual(at(rounds, 0));
    });
});
