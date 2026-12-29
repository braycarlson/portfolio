import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { Atlas } from '../engine/atlas';
import { Gpu } from '../engine/gpu';
import { Loader } from '../engine/loader';
import type { AreaName } from '../engine/moment';
import { link_programs, PROGRAMS } from '../engine/programs';
import { Queue } from '../engine/queue';
import { rehearse } from '../engine/rehearsal';
import { Scenery } from '../engine/scenery';
import { Stage } from '../engine/stage';
import { SCENES } from './all';
import { draw_image, open_graphics, type FakeDevice } from './graphics';

const AREAS: readonly AreaName[] = Object.freeze(['caves', 'forest', 'mountains', 'town']);
const SIZE = Object.freeze({ height: 900, width: 1600 });
const TICK = 0.5;
const WATCHED = 26;

interface Theater {
    readonly device: FakeDevice;
    readonly stage: Stage;
}

function find_clock(): number {
    return 0;
}

async function open_theater(area: AreaName): Promise<Theater> {
    assert(AREAS.includes(area), 'the area does not exist');

    const { device, gl } = open_graphics(SIZE);
    const gpu = new Gpu(gl);

    const queue = new Queue({ read_clock: find_clock, wait_for_frame: wait, wait_for_turn: wait });
    const supply = { loader: new Loader(draw_image), queue };

    const [programs, scenery] = await Promise.all([
        link_programs(gpu, queue),
        Scenery.open(gpu, supply, area),
    ]);

    return { device, stage: new Stage(gpu, programs, new Atlas(gpu, supply), scenery) };
}

function play({ stage }: Theater, area: AreaName): void {
    assert(!stage.gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(AREAS.includes(area), 'the area does not exist');

    const scenes = Object.values(SCENES).filter((scene) => scene.area === area);
    assert(scenes.length > 0, 'the area has no scenes');
    assert(TICK > 0, 'the time step is not positive');

    for (const scene of scenes) {
        for (const [step, lasts] of scene.lasts.entries()) {
            for (let clock = 0; clock < Math.min(lasts, WATCHED); clock += TICK) {
                const now = { aspect: 1.78, before: step, clock, left: 0, step, time: clock };
                const moment = scene.read(now);
                const seen = { center: [0, 0], lean: [0, 0], shut: 0, stay: 0 } as const;
                stage.keep(moment, seen);
                stage.draw(moment, { ...seen, stay: 0.5 });
            }
        }
    }
}

function translate(drawn: ReadonlySet<string>): string[] {
    assert(drawn.size > 0, 'the set of draw calls is empty');

    return [...drawn].map((note) => {
        const [index = '', ...rest] = note.split(', ');

        return [at(PROGRAMS, Number(index)), ...rest].join(', ');
    }).sort();
}

async function wait(): Promise<void> {
    return Promise.resolve();
}

describe.each(AREAS)('the rehearsal of the area %s', (area) => {
    test('uses all shader programs', async () => {
        const { device, stage } = await open_theater(area);
        await stage.rehearse(rehearse(area), async (pass) => { pass(); });
        const used = new Set(translate(device.drawn).map((note) => at(note.split(', '), 0)));
        expect([...used].sort()).toEqual([...PROGRAMS].sort());
    });

    test('includes all draw call states that the scenes use', async () => {
        const [rehearsed, shown] = await Promise.all([open_theater(area), open_theater(area)]);
        await rehearsed.stage.rehearse(rehearse(area), async (pass) => { pass(); });
        play(shown, area);
        const known = new Set(translate(rehearsed.device.drawn));
        const fresh = translate(shown.device.drawn).filter((note) => !known.has(note));
        expect(fresh).toEqual([]);
    });
});
