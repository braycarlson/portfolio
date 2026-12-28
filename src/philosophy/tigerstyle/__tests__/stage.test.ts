import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at, VECTOR_ZERO } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { link_programs } from '../engine/programs';
import { Stage } from '../engine/stage';
import { load_scene } from '../scenes';
import { create_library } from './fakes';
import { FakeGraphics } from './graphics';
import { play_run } from './stage';
import type { Cast } from '../engine/cast';
import type { Program, Uniforms } from '../engine/gpu';
import type { Ink } from '../engine/ink';
import type { Picture } from '../engine/scene';

const BREATH_LEAST = 0.01;
const FRAME = 0.05;
const FRESH = Object.freeze(['u_gobo', 'u_haze', 'u_picture', 'u_shade', 'u_soft']);
const GLASSY = Object.freeze({ blends: true, hides: false, tests: true });
const GLASSY_ONLY = Object.freeze(['u_dense', 'u_lines']);
const LONG = 60_000;
const MOMENT = 8;
const PASSES_LEAST = 8;
const SECONDS = 1.5;
const SMOKE_PIXELS_MOST = 3840 * 2160;
const SMOKE_SAMPLES_LEAST = 2;
const STIR = Object.freeze({ place: VECTOR_ZERO, strength: 0, way: VECTOR_ZERO });

interface Levels {
    readonly casts: Set<boolean>;
    readonly inks: Set<boolean>;
    readonly under: Set<boolean>;
}

interface Seen {
    readonly layered: Set<string>;
    readonly living: Set<number>;
    readonly smoked: Set<number>;
    readonly smoky: Set<number>;
    readonly stale: Set<string>;
    breathed: boolean;
    floors: number;
    idle: number;
    resized: number;
}

type Values = ReturnType<FakeGraphics['read']>;

async function draw_smoke(width: number, height: number): Promise<number> {
    assert(height > 0, 'the page has no height');
    assert(width > 0, 'the page has no width');

    const graphics = new FakeGraphics();
    const gpu = graphics.open();
    const stage = new Stage(gpu, await link_programs(gpu));
    const scene = await load_scene('opening', create_library(gpu));
    const pixels = new Set<number>();
    Object.assign(graphics.canvas, { height, width });

    function note(): void {
        const values = graphics.read();

        if (!values.has('u_smoky')) return;

        const size = graphics.read_size(find_image(values, 'u_smoke'));
        pixels.add(size.height * size.width);
    }

    graphics.watch = note;

    play_run(scene, { frame: FRAME, seconds: SECONDS, started: 0, step: 0 }, (picture) => {
        for (const cast of picture.casts) cast.settle(FRAME);

        stage.advance(picture, STIR);
        stage.draw(picture, 1);
    });

    assert(pixels.size === 1, 'the smoke changed its size');

    return Math.max(...pixels);
}

async function draw_levels(id: string, step: number, height: number): Promise<Levels> {
    assert(height > 0, 'the page has no height');
    assert(id.length > 0, 'a scene has a name');
    assert(step >= 0, 'the steps are counted from zero');

    const graphics = new FakeGraphics();
    const gpu = graphics.open();
    const stage = new Stage(gpu, await link_programs(gpu));
    const scene = await load_scene(id, create_library(gpu));
    const levels: Levels = { casts: new Set(), inks: new Set(), under: new Set() };
    const pictures: Picture[] = [];
    Object.assign(graphics.canvas, { height, width: Math.round(height * 16 / 9) });

    play_run(scene, { frame: FRAME, seconds: MOMENT, started: 0, step }, (picture) => {
        for (const cast of picture.casts) cast.settle(FRAME);

        pictures[0] = picture;
    });

    const { casts, inks } = at(pictures, 0);

    for (const cast of casts) listen(cast, levels.casts, levels.under);
    for (const ink of inks) listen(ink, levels.inks, levels.under);

    stage.advance(at(pictures, 0), STIR);
    stage.draw(at(pictures, 0), 1);

    return levels;
}

function find_image(values: Values, name: string): object {
    assert(name.length > 0, 'an image has a name');
    assert(values.size > 0, 'the program reads nothing');

    const image = values.get(name);
    assert(typeof image === 'object', `nothing is read from ${name}`);

    return image;
}

function listen(player: Cast | Ink, levels: Set<boolean>, under: Set<boolean>): void {
    assert(levels !== under, 'the picture and its reflection are heard apart');
    assert(player !== null, 'there is nobody to listen to');

    const draw = player.draw_paint.bind(player);

    function note(program: Program, values: Uniforms, far: boolean): void {
        assert(program.slots.length > 0, 'a program has uniforms');
        assert(typeof far === 'boolean', 'a player is far away or it is not');
        assert('u_flip' in values, 'a picture is upright or mirrored');

        (Number(values['u_flip']) > 0 ? levels : under).add(far);
        draw(program, values, far);
    }

    player.draw_paint = note;
}

function watch(graphics: FakeGraphics): Seen {
    assert(graphics.watch === null, 'somebody is watching already');

    const seen: Seen = {
        breathed: false,
        floors: 0,
        idle: 0,
        layered: new Set(),
        living: new Set(),
        resized: 0,
        smoked: new Set(),
        smoky: new Set(),
        stale: new Set(),
    };

    function note(): void {
        const values = graphics.read();
        const names = FRESH.filter((name) => values.has(name));

        if (values.has('u_fade')) {
            const { height, width } = graphics.read_size(find_image(values, 'u_picture'));
            const { canvas } = graphics;
            seen.resized += Math.abs(height - canvas.height) + Math.abs(width - canvas.width);
        }

        if (values.has('u_dense')) seen.smoked.add(graphics.frame);

        if (GLASSY_ONLY.some((name) => values.has(name))) {
            seen.layered.add(JSON.stringify(graphics.read_layering()));
        }

        if (values.has('u_under')) {
            const mirrors = at(values.get('u_floor') as readonly number[], 0) > 0;
            const smokes = at(values.get('u_smoky') as readonly number[], 0) > 0;
            seen.floors += Number(mirrors);

            for (const [name, used] of [['u_smoke', smokes], ['u_under', mirrors]] as const) {
                const drawn = graphics.read_age(find_image(values, name)) === 0;
                seen.idle += Number(drawn && !used);

                if (used) names.push(name);
            }

            if (smokes) seen.smoky.add(graphics.frame);
        }

        for (const name of names) {
            if (graphics.read_age(find_image(values, name)) !== 0) seen.stale.add(name);
        }
    }

    graphics.watch = note;

    return seen;
}

afterAll(() => { mock.restore(); });

describe.each(PAGES.map(({ id, steps }) => [id, steps.length] as const))('%s', (id, steps) => {
    test('is drawn from what the same frame drew before, at any size', async () => {
        const graphics = new FakeGraphics();
        const gpu = graphics.open();
        const stage = new Stage(gpu, await link_programs(gpu));
        const scene = await load_scene(id, create_library(gpu));
        const before = graphics.count;
        const seen = watch(graphics);
        let started = 0;

        function draw(picture: Picture): void {
            assert(picture.casts.length > 0, 'there is nobody to draw');

            for (const cast of picture.casts) cast.settle(FRAME);

            graphics.frame += 1;
            stage.advance(picture, STIR);
            stage.draw(picture, 1);
            seen.breathed ||= picture.smokes.some((source) => (source?.breath ?? 0) > BREATH_LEAST);
            seen.living.add(graphics.living.size);
        }

        for (let step = 0; step < steps; step += 1) {
            graphics.canvas.width -= 16;
            graphics.canvas.height -= 9;
            started = play_run(scene, { frame: FRAME, seconds: SECONDS, started, step }, draw);
        }

        expect([...seen.stale]).toEqual([]);
        expect(seen.idle).toBe(0);
        expect([...seen.layered]).toEqual([JSON.stringify(GLASSY)]);
        expect(seen.living.size).toBe(1);
        expect(seen.resized).toBe(0);
        expect(seen.smoky.size > 0).toBe(seen.breathed);
        expect([...seen.smoked]).toEqual([...seen.smoky]);
        expect(seen.floors > 0).toBe(id !== 'opening');
        expect(graphics.count - before).toBeGreaterThan(graphics.frame * PASSES_LEAST);
    }, LONG);
});

describe('the level of detail', () => {
    test.each([
        ['simplicity-and-elegance', 1, 90, [true], [true]],
        ['simplicity-and-elegance', 1, 2160, [false], [false]],
        ['primary-colors', 2, 720, [false, true], [false]],
    ] as const)('of %s in step %i fits a picture of %i rows', async (id, step, rows, ...found) => {
        const [casts, inks] = found;
        const levels = await draw_levels(id, step, rows);

        expect(levels.casts).toEqual(new Set(casts));
        expect(levels.inks).toEqual(new Set(inks));
        expect(levels.under).toEqual(new Set([true]));
    }, LONG);
});

describe('the smoke', () => {
    test.each([
        [492, 276],
        [1440, 810],
        [1920, 1080],
        [2560, 1440],
        [1440, 2560],
    ])('has several samples for each of %i by %i pixels', async (width, height) => {
        const pixels = await draw_smoke(width, height);

        expect(pixels).toBeGreaterThan(width * height * SMOKE_SAMPLES_LEAST);
        expect(pixels).toBeLessThan(SMOKE_PIXELS_MOST * 1.01);
    }, LONG);
});
